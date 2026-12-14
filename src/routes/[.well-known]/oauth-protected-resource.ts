// Maintained in this repository for independent hosting; not editor-generated.
// route: /.well-known/oauth-protected-resource
// emitted to: src/routes/[.well-known]/oauth-protected-resource.ts

import { createFileRoute } from "@tanstack/react-router";

import { createTanStackOAuthProtectedResourceMetadataHandler } from "@lovable.dev/mcp-js/stacks/tanstack";

import mcp from "../../lib/mcp/index";

export const Route = createFileRoute("/.well-known/oauth-protected-resource")({
  server: {
    handlers: {
      ANY:
        process.env["RITMEIA_EXTERNAL_MCP"] === "enabled"
          ? createTanStackOAuthProtectedResourceMetadataHandler(mcp, {
              resourcePath: "/mcp",
              metadataPath: "/.well-known/oauth-protected-resource",
            })
          : () => new Response(null, { status: 404 }),
    },
  },
});
