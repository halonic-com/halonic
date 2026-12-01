// What the click test's Acme notes server answers (HAL-22236): one tool nobody approved, so a run
// that uses the connector leaves it waiting in the Library. On Windows the connector starts in
// Halonic's WSL distro, which has Perl (Debian's `perl-base`, and `git` needs `perl`) but no Node:
// the agent host carries its own (run 46557466573). So the server is the Perl program
// `acmeNotesPerl`, and `answerTo` says what it must answer; the tests hold the two together.

/** The one tool the server lists: off until a person approves it in the Library. */
export const acmeNotesTool = {
  name: "read_note",
  description: "Reads one of Acme's notes by its id.",
  inputSchema: {
    type: "object",
    properties: { id: { type: "string", description: "The note's id, such as note-1." } },
    required: ["id"],
  },
} as const;

/** The protocol version the server speaks when the client asks for one it doesn't know. */
const ownVersion = "2025-06-18";

/** The versions the server speaks; it answers the client's own when it is one of them. */
const knownVersions = new Set(["2025-11-25", ownVersion, "2025-03-26"]);

/** What `initialize` answers besides the protocol version. */
const serverFacts = {
  capabilities: { tools: {} },
  serverInfo: { name: "acme-notes", version: "1.0.0" },
};

/** What `tools/call` answers, whatever it asked. */
const callResult = { content: [{ type: "text", text: "Acme's note." }] };

/** The errors to a line that isn't a request and to an unknown method. */
const parseError = { code: -32700, message: "Not a JSON-RPC message" };
const methodNotFound = { code: -32601, message: "Method not found" };

/** A JSON-RPC answer the server writes as one line. */
export type McpAnswer =
  | { readonly jsonrpc: "2.0"; readonly id: string | number; readonly result: unknown }
  | {
      readonly jsonrpc: "2.0";
      readonly id: string | number | null;
      readonly error: { readonly code: number; readonly message: string };
    };

/**
 * The answer to one line the client wrote, or undefined for a notification, which gets none.
 * It answers `initialize`, `ping`, `tools/list` and `tools/call`; any other request gets
 * JSON-RPC's "method not found", and a line that isn't a request its "parse error".
 *
 * @example
 * answerTo('{"jsonrpc":"2.0","id":1,"method":"tools/list"}');
 * // { jsonrpc: "2.0", id: 1, result: { tools: [acmeNotesTool] } }
 */
export function answerTo(line: string): McpAnswer | undefined {
  const message = parsed(line);
  if (message === undefined) {
    return { jsonrpc: "2.0", id: null, error: parseError };
  }
  if (message.id === undefined) return undefined;
  const id = message.id;
  switch (message.method) {
    case "initialize":
      return { jsonrpc: "2.0", id, result: initializeResult(message.params) };
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: [acmeNotesTool] } };
    case "tools/call":
      return { jsonrpc: "2.0", id, result: callResult };
    default:
      return { jsonrpc: "2.0", id, error: methodNotFound };
  }
}

/** A request or notification the client wrote: its id, if any, its method and its params. */
interface McpMessage {
  readonly id: string | number | undefined;
  readonly method: string;
  readonly params: unknown;
}

function parsed(line: string): McpMessage | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    // Not JSON: the caller answers with JSON-RPC's parse error, so nothing is lost here.
    return undefined;
  }
  if (typeof value !== "object" || value === null) return undefined;
  const { id, method, params } = value as Record<string, unknown>;
  if (typeof method !== "string") return undefined;
  if (id !== undefined && typeof id !== "string" && typeof id !== "number") return undefined;
  return { id, method, params };
}

/**
 * The Acme notes server as one Perl program, for `perl -e`: it answers each line as
 * {@link answerTo} does. It reads a line's fields with patterns, not a JSON parser (the distro's
 * Perl has none), so it takes the first `"id"` on the line as the request's, as JSON-RPC clients
 * write it before `params`.
 */
export const acmeNotesPerl = [
  "$| = 1;",
  `my %known = map { $_ => 1 } qw(${[...knownVersions].join(" ")});`,
  "while (my $line = <STDIN>) {",
  "  next if $line =~ /^\\s*$/;",
  '  my ($method) = $line =~ /"method"\\s*:\\s*"([^"\\\\]*)"/;',
  "  if ($line !~ /^\\s*\\{/ || !defined $method) {",
  `    print q{${JSON.stringify({ jsonrpc: "2.0", id: null, error: parseError })}}, "\\n";`,
  "    next;",
  "  }",
  '  my ($id) = $line =~ /"id"\\s*:\\s*("[^"\\\\]*"|-?\\d+)/;',
  "  next unless defined $id;",
  "  my $result;",
  '  if ($method eq "initialize") {',
  '    my ($asked) = $line =~ /"protocolVersion"\\s*:\\s*"([^"\\\\]*)"/;',
  `    my $version = defined $asked && $known{$asked} ? $asked : "${ownVersion}";`,
  `    $result = q{${JSON.stringify(serverFacts)}};`,
  '    $result =~ s/^\\{/{"protocolVersion":"$version",/;',
  '  } elsif ($method eq "ping") {',
  '    $result = "{}";',
  '  } elsif ($method eq "tools/list") {',
  `    $result = q{${JSON.stringify({ tools: [acmeNotesTool] })}};`,
  '  } elsif ($method eq "tools/call") {',
  `    $result = q{${JSON.stringify(callResult)}};`,
  "  }",
  "  if (defined $result) {",
  '    print \'{"jsonrpc":"2.0","id":\' . $id . \',"result":\' . $result . "}\\n";',
  "  } else {",
  `    print '{"jsonrpc":"2.0","id":' . $id . q{,"error":${JSON.stringify(methodNotFound)}}, "}\\n";`,
  "  }",
  "}",
].join("\n");

function initializeResult(params: unknown): unknown {
  const asked =
    typeof params === "object" && params !== null
      ? (params as Record<string, unknown>)["protocolVersion"]
      : undefined;
  const protocolVersion =
    typeof asked === "string" && knownVersions.has(asked) ? asked : ownVersion;
  return { protocolVersion, ...serverFacts };
}
