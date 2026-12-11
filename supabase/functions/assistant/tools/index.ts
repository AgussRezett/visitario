// Every tool Vito has. A closed list: no SQL, no URLs, nothing the app can't do. Each one
// runs as the person (see types.ts). Writing tools come with a confirmation (stage 3).
import { searchStores } from './stores.ts'
import { teamDay } from './team.ts'
import { tool, type Tool } from './types.ts'

export const TOOLS: Tool<unknown>[] = [tool(teamDay), tool(searchStores)]
