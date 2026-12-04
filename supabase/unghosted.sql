-- Unghosted landing page preview (4 Dec 2026). ALREADY APPLIED to project acdpgarasgfhvupzsbxf. Kept as the record.
insert into public.dw_project_keys (slug, doc, file_salt, file_iter) values
  ('unghosted','site','shCrJlgm7qyAmf2tEc8nmA==',600000);
insert into public.dw_projects (slug,name,sector,blurb,kind,status,is_live,has_preview,has_report,pages,sort_order,published)
values ('unghosted','Unghosted','AI lead reactivation agency','Own product with Mario Blanco Romero: done-for-you AI SMS/WhatsApp lead reactivation for UK businesses, PECR-first, published pricing, Mario''s book as lead magnet. One-page landing mockup.','preview','build',false,true,false,1,259,false);
-- Passphrase is in dw_project_secrets (not in this file).
-- v2 (4 Dec 2026): Campfire + Abacum blend, logo options A Ping / B Bubble / C Reply (switcher bottom left), animations, Pexels photos hotlinked. Re-locked with the same passphrase, salt above updated.
-- v2.1 (4 Dec 2026): menu sits below the Dunnworks preview strip; smaller logo switcher on phones. Salt above updated.
-- v2.2 (4 Dec 2026): Reply logo (C) chosen, switcher removed. Salt above updated.
-- v2.3 (4 Dec 2026): phone fixes: chat card fixed height (messages slide up), no float on mobile, no double-tap zoom, no sideways overflow. Salt above updated.
-- v2.4 (4 Dec 2026): iOS zoom fix: page resets zoom on open; lock.mjs passphrase box now 16px so iPhones stop zooming in. Salt above updated.
-- v2.5 (4 Dec 2026): desktop: announcement bar and menu stick together under the Dunnworks strip; removed body overflow-x:hidden that stopped sticky working. Salt above updated.
-- v2.6 (4 Dec 2026): desktop header now position:fixed with a measured spacer (sticky was unreliable). Salt above updated.
