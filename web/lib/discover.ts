import 'server-only';
import {createDiscoveryEngine} from './discovery-engine.mjs';
export const searchWorks=createDiscoveryEngine({openAlexKey:process.env.OPENALEX_API_KEY||''});
