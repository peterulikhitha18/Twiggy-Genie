import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export interface MCPToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface MCPToolCallOutput {
  isError: boolean;
  structuredContent?: Record<string, unknown>;
  text: string;
}

export class MCPClientError extends Error {
  code: string;
  statusCode?: number;

  constructor(code: string, message: string, statusCode?: number) {
    super(message);
    this.name = "MCPClientError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function getMcpEndpointUrl(): string {
  const base = (
    process.env.MCP_SERVER_URL || "http://127.0.0.1:8001"
  ).replace(/\/$/, "");
  return base.endsWith("/mcp") ? base : `${base}/mcp`;
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new MCPClientError(
              "MCP_TIMEOUT",
              `${label} timed out after ${timeoutMs}ms.`,
              504
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class TwiggyMCPClient {
  private readonly endpointUrl: string;
  private readonly bearerToken: string;
  private readonly timeoutMs: number;
  private client: Client | null = null;
  private transport: StreamableHTTPClientTransport | null = null;

  constructor(
    bearerToken: string,
    options: { endpointUrl?: string; timeoutMs?: number } = {}
  ) {
    if (!bearerToken) {
      throw new MCPClientError(
        "NOT_AUTHENTICATED",
        "Bearer token is required for MCP requests.",
        401
      );
    }
    this.bearerToken = bearerToken;
    this.endpointUrl = options.endpointUrl || getMcpEndpointUrl();
    this.timeoutMs = options.timeoutMs ?? 15000;
  }

  async connect(): Promise<void> {
    if (this.client) return;

    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      const transport = new StreamableHTTPClientTransport(
        new URL(this.endpointUrl),
        {
          requestInit: {
            headers: {
              Authorization: `Bearer ${this.bearerToken}`,
            },
          },
        }
      );
      const client = new Client(
        { name: "twiggy-genie-bff", version: "0.1.0" },
        { capabilities: {} }
      );
      try {
        await withTimeout(
          client.connect(transport),
          this.timeoutMs,
          "MCP connect"
        );
        this.transport = transport;
        this.client = client;
        return;
      } catch (err) {
        lastError = err;
        try {
          await transport.close();
        } catch {
          // ignore cleanup failure
        }
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("401")) {
          throw new MCPClientError(
            "MCP_UNAUTHORIZED",
            "Authentication rejected by MCP server.",
            401
          );
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
    }

    throw new MCPClientError(
      "MCP_CONNECTION_FAILED",
      lastError instanceof Error
        ? lastError.message
        : "Unable to connect to Remote Twiggy MCP Server.",
      503
    );
  }

  async listTools(): Promise<MCPToolDefinition[]> {
    await this.connect();
    if (!this.client) {
      throw new MCPClientError("MCP_NOT_CONNECTED", "MCP client not connected.");
    }
    const res = await withTimeout(
      this.client.listTools(),
      this.timeoutMs,
      "MCP tools/list"
    );
    return res.tools.map((t) => ({
      name: t.name,
      description: t.description || "",
      inputSchema: (t.inputSchema as Record<string, unknown>) || {
        type: "object",
        properties: {},
      },
    }));
  }

  async callTool(
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<MCPToolCallOutput> {
    await this.connect();
    if (!this.client) {
      throw new MCPClientError("MCP_NOT_CONNECTED", "MCP client not connected.");
    }
    const res = await withTimeout(
      this.client.callTool({ name, arguments: args }),
      this.timeoutMs,
      `MCP tool ${name}`
    );

    const contentArr = Array.isArray(res.content) ? res.content : [];
    const textParts = contentArr
      .filter(
        (c): c is { type: "text"; text: string } =>
          typeof c === "object" &&
          c !== null &&
          (c as { type?: string }).type === "text" &&
          typeof (c as { text?: unknown }).text === "string"
      )
      .map((c) => c.text);
    const text = textParts.join("\n");

    const structured =
      res.structuredContent &&
      typeof res.structuredContent === "object" &&
      !Array.isArray(res.structuredContent)
        ? (res.structuredContent as Record<string, unknown>)
        : undefined;

    return {
      isError: Boolean(res.isError),
      structuredContent: structured,
      text,
    };
  }

  async close(): Promise<void> {
    if (this.transport) {
      try {
        await this.transport.close();
      } catch {
        // ignore close errors
      }
    }
    this.transport = null;
    this.client = null;
  }
}
