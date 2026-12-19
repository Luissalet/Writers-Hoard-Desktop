import {assertEngineEnabled,BridgeError,optString,requireString,resolveProjectId,withAudit,type ToolArgs} from '@/services/aiBridge/tools/shared';
import {getPublishedEdition,listPublishedEditions,publishEdition,restorePublishedEdition} from './store';
import {describeEditionOwner,editionOwnerKey,listEditionAddresses,serveEditionAddress,withdrawEditionAddress} from './hosting';
import { auditHostedAddress } from '@/services/wikiProfiles/hosting';
import type {ReadHostAddress} from '@/services/wikiProfiles/hostingTypes';
const described=<T extends ReadHostAddress>(address:T)=>({...address,owner:describeEditionOwner(address.ownerKey)});
function expected(args:ToolArgs){if(typeof args.expectedRevision!=='number'||!Number.isSafeInteger(args.expectedRevision)||args.expectedRevision<0)throw new BridgeError('bad-args','expectedRevision must be a nonnegative integer.');return args.expectedRevision;}
function selection(value:unknown,optional=false):string[]|undefined{if(optional&&value===undefined)return;if(!Array.isArray(value)||!value.length||value.some(id=>typeof id!=='string'||!id)||new Set(value).size!==value.length)throw new BridgeError('bad-args','chapterIds must contain unique chapter ids in publication order.');return value;}
export const PUBLISHED_EDITION_HANDLERS:Record<string,(args:ToolArgs)=>Promise<unknown>>={
 wh_published_edition_list:args=>listPublishedEditions(resolveProjectId(args),optString(args,'eraId'),args.writingScope as import('@/engines/writings/manuscripts').WritingSelection|undefined),
 wh_published_edition_read:async args=>{const edition=await getPublishedEdition(resolveProjectId(args),requireString(args,'editionId'));return{...edition,reader:args.includeHtml===true?edition.reader:{filename:edition.reader.filename,sha256:edition.reader.sha256,characters:edition.reader.html.length}};},
 wh_published_edition_publish:async args=>{const projectId=resolveProjectId(args);await assertEngineEnabled(projectId,'writings');if(args.locale!=='es'&&args.locale!=='en')throw new BridgeError('bad-args','locale must be es or en.');const result=await publishEdition({projectId,writingScope:args.writingScope as import('@/engines/writings/manuscripts').WritingSelection|undefined,eraId:optString(args,'eraId'),chapterIds:selection(args.chapterIds)!,chapterDraftIds:args.chapterDraftIds as Record<string,string>|undefined,title:requireString(args,'title'),locale:args.locale,expectedRevision:expected(args),supersedesEditionId:optString(args,'supersedesEditionId')});return{editionId:result.edition.id,title:result.edition.title,publishedAt:result.edition.publishedAt,chapterIds:result.edition.chapters.map(chapter=>chapter.writing.id),sha256:result.edition.reader.sha256,revision:result.revision};},
 wh_published_edition_host_list:async args=>{
  if(args.allProjects===true){if(args.projectId!==undefined||args.editionId!==undefined)throw new BridgeError('bad-args','allProjects lists the whole local registry; omit projectId and editionId.');return{addresses:(await listEditionAddresses({})).map(described)};}
  const projectId=resolveProjectId(args),editionId=optString(args,'editionId');
  return{addresses:(await listEditionAddresses({projectId,...(editionId?{ownerKey:editionOwnerKey(await getPublishedEdition(projectId,editionId))}:{})})).map(described)};
 },
 wh_published_edition_host_publish: async args => {
  const projectId = resolveProjectId(args);
  await assertEngineEnabled(projectId, 'writings');
  if (args.audience !== 'public' && args.audience !== 'unlisted') throw new BridgeError('bad-args', 'audience must be public or unlisted.');
  const address = await serveEditionAddress({
   projectId, editionId: requireString(args, 'editionId'), slug: requireString(args, 'slug'),
   audience: args.audience, expectedRevision: expected(args),
  }, true);
  return auditHostedAddress(described(address));
 },
 wh_published_edition_host_withdraw: async args => {
  const projectId = resolveProjectId(args);
  const address = await withdrawEditionAddress({
   projectId, ownerKey: requireString(args, 'ownerKey'), slug: requireString(args, 'slug'), expectedRevision: expected(args),
  }, true);
  return auditHostedAddress(described(address));
 },
 wh_published_edition_restore:async args=>{const projectId=resolveProjectId(args);await assertEngineEnabled(projectId,'writings');const result=await restorePublishedEdition({projectId,targetManuscriptId:optString(args,'targetManuscriptId'),editionId:requireString(args,'editionId'),chapterIds:selection(args.chapterIds,true),targetEraId:optString(args,'eraId'),expectedRevision:expected(args)});return withAudit(result,{projectId,entityId:result.writings[0]?.id,entityIds:result.writings.map(writing=>writing.id),table:'writings',kind:'create',summary:'restored published selection as new drafts'});},
};
