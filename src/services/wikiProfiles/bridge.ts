import {captureWikiSnapshot,wikiSource} from './snapshot';
import {wikiDocumentCatalog} from './documents';
import {BridgeError,resolveProjectId,resolveProjectForEngine,requireString,type ToolArgs} from '@/services/aiBridge/tools/shared';
import {buildWorldWiki,loadWorldWikiData} from '@/services/worldWikiExport';
import {validateWikiOptions} from './validation';
import {wikiProfileChanges} from './changes';
import {listWikiProfiles,getWikiProfile,saveWikiProfile,deleteWikiProfile,publishWikiProfile,getWikiEdition,restoreWikiConfiguration} from './store';
import { auditHostedAddress, listWikiAddresses, serveWikiEdition, withdrawWikiAddress } from './hosting';
function revision(args:ToolArgs,nullable=false){if(nullable&&args.expectedRevision===null)return null;if(typeof args.expectedRevision!=='number'||!Number.isSafeInteger(args.expectedRevision)||args.expectedRevision<0)throw new BridgeError('bad-args', 'expectedRevision must be a nonnegative integer.');return args.expectedRevision;}
export const WIKI_PROFILE_HANDLERS={
 async wh_wiki_profiles_list(args:ToolArgs){return{profiles:await listWikiProfiles(resolveProjectId(args))};},
 async wh_wiki_profile_get(args:ToolArgs){const projectId=resolveProjectId(args),profile=await getWikiProfile(projectId,requireString(args,'profileId'));return args.includeDocuments===true?{...profile,documents:wikiDocumentCatalog(wikiSource(await captureWikiSnapshot({projectId,eraId:profile.options.eraId})))}:profile;},
 async wh_wiki_profile_save(args:ToolArgs){const projectId=await resolveProjectForEngine(args,'codex');validateWikiOptions(args.options);return saveWikiProfile(projectId,{id:typeof args.profileId==='string'?args.profileId:undefined,name:requireString(args,'name'),options:args.options},revision(args,true));},
 async wh_wiki_profile_delete(args:ToolArgs){await deleteWikiProfile(await resolveProjectForEngine(args,'codex'),requireString(args,'profileId'),revision(args)!);return{deleted:true};},
 async wh_wiki_profile_preview(args:ToolArgs){const projectId=resolveProjectId(args),profile=await getWikiProfile(projectId,requireString(args,'profileId'));return buildWorldWiki(await loadWorldWikiData(projectId,profile.options),profile.options);},
 wh_wiki_profile_publish:async(args:ToolArgs)=>publishWikiProfile(await resolveProjectForEngine(args,'codex'),requireString(args,'profileId'),revision(args)!),
 wh_wiki_profile_changes:(args:ToolArgs)=>wikiProfileChanges(resolveProjectId(args),requireString(args,'profileId')),
 wh_wiki_edition_read:(args:ToolArgs)=>getWikiEdition(resolveProjectId(args),requireString(args,'profileId'),requireString(args,'editionId')),
 wh_wiki_profile_restore_config:async(args:ToolArgs)=>restoreWikiConfiguration(await resolveProjectForEngine(args,'codex'),requireString(args,'profileId'),requireString(args,'editionId'),revision(args)!),
 async wh_wiki_host_list(args:ToolArgs){
   if(args.allProjects===true){
     if(args.projectId!==undefined || args.profileId!==undefined) throw Error('wiki_host_owner_invalid');
     return {addresses:await listWikiAddresses({})};
   }
   return {addresses:await listWikiAddresses({projectId:resolveProjectId(args),profileId:args.profileId===undefined?undefined:requireString(args,'profileId')})};
 },
 async wh_wiki_host_publish(args:ToolArgs){
   const projectId = await resolveProjectForEngine(args,'codex');
   const audience = args.audience;
   if(audience!=='public' && audience!=='unlisted') throw Error('wiki_host_audience_invalid');
   const coverImage = args.coverImage;
   if (coverImage !== undefined && coverImage !== null && typeof coverImage !== 'string') throw new BridgeError('bad-args', 'coverImage must be a local image data URL or null.');
   return auditHostedAddress(await serveWikiEdition({
     coverImage, projectId, profileId: requireString(args, 'profileId'), editionId: requireString(args, 'editionId'),
     slug: requireString(args, 'slug'), audience, expectedRevision: revision(args)!,
   }, true));
 },
 async wh_wiki_host_withdraw(args: ToolArgs) {
   const projectId = resolveProjectId(args);
   return auditHostedAddress(await withdrawWikiAddress({
     projectId, profileId: requireString(args, 'profileId'), slug: requireString(args, 'slug'), expectedRevision: revision(args)!,
   }, true));
 },
};
