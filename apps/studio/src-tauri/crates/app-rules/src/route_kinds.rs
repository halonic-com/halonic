//! How a route is called and how it answers: the agent host's table and the
//! engine routes a page may call through the shell both use them.

/// How a route is called.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Method {
    Get,
    Post,
}

/// Whether a route answers once with JSON or with an NDJSON stream.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Answer {
    Json,
    Stream,
}
