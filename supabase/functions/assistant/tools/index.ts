// Every tool Vito has. A closed list: no SQL, no URLs, nothing the app can't do. Each one
// runs as the person (see types.ts), so it only sees what they could in the app. Writing
// tools come with a confirmation (stage 3).
import { directory } from './directory.ts'
import { issues } from './issues.ts'
import { memberDay, people, toReview } from './people.ts'
import { results } from './results.ts'
import { requests, sellers } from './sellers.ts'
import { searchStores, storeHistory, unvisited } from './stores.ts'
import { teamDay } from './team.ts'
import { tool, type Tool } from './types.ts'

export const TOOLS: Tool<unknown>[] = [
  tool(teamDay), tool(people), tool(memberDay), tool(toReview),
  tool(searchStores), tool(storeHistory), tool(unvisited), tool(directory),
  tool(results), tool(sellers), tool(requests), tool(issues),
]
