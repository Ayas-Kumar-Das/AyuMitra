// Credits text copied unchanged from the NHS website, as its reuse terms ask. The source list
// and the "why this answer" panel show it under the copied text.

/** Copy date, link to the NHS page and licence, kept apart from AyuTann's own wording. */
export function NhsCredit({ attribution, url }: { attribution: string; url?: string }) {
  return (
    <p className="m-0 text-xs">
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer">
          {attribution}
        </a>
      ) : (
        attribution
      )}
      . Information from the NHS website is licensed under the{' '}
      <a
        href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Open Government Licence v3.0
      </a>
      . The text above is an unchanged copy of UK advice. AyuTann’s answer is in its own words. In
      an emergency in India, call 112.
    </p>
  );
}
