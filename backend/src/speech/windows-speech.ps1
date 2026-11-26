# Runs the installed Windows speech recognizer on a local recording and returns the words it
# recognized. The development speech adapter for either assistant starts it when Windows
# recognition is selected.

# Uses an installed Windows speech recognizer to transcribe a local test clip.

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Speech
$engine = [System.Speech.Recognition.SpeechRecognitionEngine]::new([System.Globalization.CultureInfo]::GetCultureInfo('en-US'))
$audio = [System.IO.MemoryStream]::new()
try {
    [Console]::OpenStandardInput().CopyTo($audio)
    $audio.Position = 0
    $engine.LoadGrammar([System.Speech.Recognition.DictationGrammar]::new())
    $engine.SetInputToWaveStream($audio)
    $phrases = [System.Collections.Generic.List[string]]::new()
    $null = Register-ObjectEvent -InputObject $engine -EventName SpeechRecognized -SourceIdentifier 'phrase'
    $null = Register-ObjectEvent -InputObject $engine -EventName RecognizeCompleted -SourceIdentifier 'complete'
    $engine.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
    while ($true) {
        $event = Wait-Event -Timeout 16
        if ($null -eq $event) { throw 'Speech recognition timed out.' }
        Remove-Event -EventIdentifier $event.EventIdentifier
        if ($event.SourceIdentifier -eq 'complete') {
            if ($event.SourceEventArgs.Error) { throw 'Speech recognition failed.' }
            break
        }
        $result = $event.SourceEventArgs.Result
        if ($result -and $result.Confidence -ge 0.35) { $phrases.Add($result.Text) }
    }
    [Console]::WriteLine(($phrases -join ' '))
} finally {
    Unregister-Event -SourceIdentifier 'phrase' -ErrorAction SilentlyContinue
    Unregister-Event -SourceIdentifier 'complete' -ErrorAction SilentlyContinue
    $engine.Dispose()
    $audio.Dispose()
}
