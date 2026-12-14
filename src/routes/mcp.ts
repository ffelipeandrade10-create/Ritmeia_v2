// Maintained in this repository for independent hosting; not editor-generated.
// route: /mcp
// emitted to: src/routes/mcp.ts

import { createFileRoute } from "@tanstack/react-router";

import { createTanStackMcpHandler } from "@lovable.dev/mcp-js/stacks/tanstack";

import mcp from "../lib/mcp/index";

export const Route = createFileRoute("/mcp")({
  server: {
    handlers: {
      ANY:
        process.env["RITMEIA_EXTERNAL_MCP"] === "enabled"
          ? createTanStackMcpHandler(mcp, {
              resourcePath: "/mcp",
              metadataPath: "/.well-known/oauth-protected-resource",
            })
          : () => new Response(null, { status: 404 }),
    },
  },
});
