// Sends one chat reply back to the browser, used by both the live preview server and the
// local development server so they stream replies in exactly the same way.
//
// When the browser asks for a stream (Accept: application/x-ndjson), each line is one JSON
// object: progress steps ({ stage }), pieces of text ({ delta }), then either the finished
// reply ({ reply }) or an error ({ error, status }). Otherwise the reply is sent whole.

/** Shared NDJSON reply streaming for the preview and development chat servers. */

const streamType = 'application/x-ndjson; charset=utf-8';

/**
 * Prepares a reply stream for one request. Pass `callbacks` to the conversation service's
 * `send()` options, then call `finish(reply)` or `fail(issue)` exactly once.
 */
export function createReplyStream(request, response) {
  const wanted = request.headers.accept === 'application/x-ndjson';
  let open = false;

  // Start the stream on the first line written, so a request that fails before any
  // output can still answer with an ordinary HTTP error status.
  const write = (value) => {
    if (!open) {
      if (!response.headersSent) response.setHeader('Content-Type', streamType);
      open = true;
    }
    response.write(JSON.stringify(value) + '\n');
  };

  return {
    /** True once any line has been sent; errors must then travel inside the stream. */
    get open() {
      return open || response.headersSent;
    },

    /** Progress and text callbacks for the conversation service (empty when not streaming). */
    callbacks: wanted
      ? {
          onStage: (stage, detail) => write({ stage, ...detail }),
          onDelta: (delta) => write({ delta }),
        }
      : {},

    /** Sends the finished reply: the last stream line, or the whole JSON body. */
    finish(reply) {
      if (!wanted) {
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.end(JSON.stringify(reply));
        return;
      }
      write({ reply });
      response.end();
    },

    /**
     * Sends an error. Inside an open stream it becomes the last line; otherwise it is an
     * ordinary JSON error with the HTTP status. `extra` adds fields such as a request ID.
     */
    fail(issue, extra = {}) {
      const error = { code: issue.code, message: issue.message, ...extra };
      if (open || response.headersSent) {
        response.end(JSON.stringify({ error, status: issue.status }) + '\n');
        return;
      }
      response.statusCode = issue.status;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.end(JSON.stringify({ error }));
    },
  };
}
