// stdio entry point, for local MCP clients (e.g. Claude Desktop):
//   { "command": "node", "args": ["/path/to/tt-hub/mcp/src/stdio.js"] }
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server.js';

await createServer().connect(new StdioServerTransport());
