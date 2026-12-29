import type { Release } from './releaseType'
import { releases01 } from './releases01'
import { releases02 } from './releases02'
import { releases03 } from './releases03'
import { releases04 } from './releases04'
import { releases05 } from './releases05'
import { releases06 } from './releases06'
import { releases07 } from './releases07'

export type { Release }
export const RELEASES: Release[] = [...releases01, ...releases02, ...releases03, ...releases04, ...releases05, ...releases06, ...releases07]
