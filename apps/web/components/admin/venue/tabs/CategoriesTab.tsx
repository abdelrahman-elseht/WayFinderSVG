'use client';
// Owns: the "Categories" page of the CMS (D163, D166) in three steps: choose a category (and order them); change its names, places and groups, or delete it;
// check what visitors will see (their own category row) and publish. One interface language at a time, both names side by side.
// Does not own: the draft, saving and publishing (../venue-cms.tsx), the rules (lib/venue/categories.ts), the pure edits (../categories/categories-model.ts),
// choosing places (../categories/PlacePicker.tsx), ordering (../../useReorder.ts) or the visitor's tree (lib/place-categories.ts).
// Tests: tests/integration/cms-categories-tab.test.tsx
import { useMemo, useRef, useState } from 'react';
import { GripVertical } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection } from '@wayfinding/i18n';
import { categoryTree } from '../../../../lib/place-categories';
import { LIMITS, newId, stableText, type VenueCategory, type VenueCategoryGroup, type VenueSection } from '../../../../lib/venue';
import { CategoryList } from '../../../search/CategoryList';
import { useReorder } from '../../useReorder';
import { useSay, type Say } from '../../studio/language';
import { Finish, Row, Step } from '../../studio/Steps';
import { Pair } from '../../studio/Fields';
import { changes, currentList, moveTo, placeChoices, pruned, unplacedCount, type Choice } from '../categories/categories-model';
import { ChoiceThumb, PlacePicker } from '../categories/PlacePicker';
import type { VenueTab } from '../venue-tab';
import { useVenueCms } from '../venue-cms';
import '../../../search/search.css';
import './categories-tab.css';

/** The other sections of the shared draft, as staff know them (their tabs' names). */
const OTHER: Partial<Record<VenueSection, [string, string]>> = {
  settings: ['Settings', 'الإعدادات'], points: ['Points', 'النقاط'], retiredPointIds: ['Points', 'النقاط'], places: ['Shops', 'المحلات'], roomTags: ['Shops', 'المحلات'], ads: ['Ads', 'الإعلانات'], offers: ['Offers', 'العروض'],
};
const shown = (node: VenueCategoryGroup, language: Language, say: Say) => node.name[language].trim() || node.name.en.trim() || node.name.ar.trim() || say('(no name)', '(بلا اسم)');
const count = (n: number, say: Say) => say(n === 1 ? '1 place' : `${n} places`, `الأماكن: ${n}`);

function Handle({ label, ...props }: { label: string } & ReturnType<ReturnType<typeof useReorder>['handle']>) {
  return <button type="button" className="cg-handle" aria-label={label} {...props}><GripVertical aria-hidden="true" /></button>;
}

function Names({ node, problem, say, autoFocus, onName }: { node: VenueCategoryGroup; problem: boolean; say: Say; autoFocus?: boolean; onName: (name: VenueCategoryGroup['name']) => void }) {
  // A new category or group starts in its first name box.
  return <div ref={box => { if (box && autoFocus && !box.dataset.focused) { box.dataset.focused = '1'; box.querySelector('input')?.focus(); } }}>
    <Pair en="Name" ar="الاسم" maxLength={LIMITS.name} testid="category-name" invalid={problem} error={problem ? say('Write the name in English and Arabic.', 'اكتب الاسم بالإنجليزية والعربية.') : undefined}
      value={node.name} onChange={(language, value) => onName({ ...node.name, [language]: value })} />
  </div>;
}

/** One line that opens into the question, so nothing is deleted by one press. */
function Delete({ label, question, say, onDelete }: { label: string; question: string; say: Say; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  return <Row title={label} open={open} onToggle={() => setOpen(!open)} testid="category-delete">
    <p>{question}</p>
    <div className="st-actions">
      <button type="button" className="st-btn" data-danger="" data-testid="category-delete-confirm" onClick={onDelete}>{say('Delete', 'حذف')}</button>
      <button type="button" className="st-btn" onClick={() => setOpen(false)}>{say('Keep it', 'الإبقاء عليه')}</button>
    </div>
  </Row>;
}

function Panel({ hold, shown: onScreen = true }: { /** True when the studio holds saving back (CmsEditor.tsx). */ hold?: () => boolean; /** False while another page is open. */ shown?: boolean }) {
  const venue = useVenueCms(); const { draft, published, rooms, drawing, edit, problems } = venue;
  const { language, say } = useSay(); const dir = getDirection(language);
  const [chosenId, setChosenId] = useState(''); const [open, setOpen] = useState(''); const [fresh, setFresh] = useState('');
  const add = useRef<HTMLButtonElement>(null);
  const choices = useMemo(() => placeChoices(draft, rooms, drawing), [draft, rooms, drawing]);
  const known = useMemo(() => new Set([...Object.values(rooms).flat().map(room => room.id), ...choices.map(choice => choice.id), ...draft.points.map(point => `point:${point.id}`)]), [rooms, choices, draft.points]);
  const list = currentList(draft.categories, choices);
  const tree = categoryTree(choices, list);
  const inTree = new Map(tree.map(node => [node.id, node]));
  const chosen = list.find(category => category.id === chosenId);

  const change = (update: (current: VenueCategory[]) => VenueCategory[]) => edit('categories', current => pruned(update(currentList(current, choices)), known));
  const patch = (id: string, to: (category: VenueCategory) => VenueCategory) => change(current => current.map(category => category.id === id ? to(category) : category));
  const patchGroup = (id: string, groupId: string, to: (group: VenueCategoryGroup) => VenueCategoryGroup) => patch(id, category => ({ ...category, groups: category.groups.map(group => group.id === groupId ? to(group) : group) }));
  const tick = <T extends VenueCategoryGroup>(node: T, ref: string, on: boolean): T => ({ ...node, places: on ? [...node.places, ref] : node.places.filter(item => item !== ref) });
  const taken = () => list.flatMap(category => [category.id, ...category.groups.map(group => group.id)]);
  const broken = new Set(problems.filter(problem => problem.section === 'categories' && problem.field === 'name').map(problem => problem.id));

  const moved = (nodes: readonly VenueCategoryGroup[]) => ({ rtl: dir === 'rtl', say: (id: string, at: number, total: number) => {
    const node = nodes.find(item => item.id === id); const name = node ? shown(node, language, say) : '';
    return say(`${name} moved to position ${at} of ${total}.`, `انتقل ${name} إلى الموضع ${at} من ${total}.`);
  } });
  const move = (id: string, overId: string) => change(current => moveTo(current, id, overId));
  const visible = list.filter(category => inTree.has(category.id)); const hidden = list.filter(category => !inTree.has(category.id));
  const order = useReorder(visible.map(item => item.id), move, moved(visible));
  const hiddenOrder = useReorder(hidden.map(item => item.id), move, moved(hidden));
  const groups = chosen?.groups ?? [];
  const groupOrder = useReorder(groups.map(item => item.id), (id, overId) => patch(chosenId, category => ({ ...category, groups: moveTo(category.groups, id, overId) })), moved(groups));

  const rows = (nodes: VenueCategory[], sort: ReturnType<typeof useReorder>) => <ul className="cg-list">{nodes.map(category => <li key={category.id} {...sort.item(category.id)} data-chosen={category.id === chosenId || undefined}>
    <Handle label={say(`Move ${shown(category, language, say)} with the arrow keys or by dragging`, `حرّك ${shown(category, language, say)} بالأسهم أو بالسحب`)} {...sort.handle(category.id)} />
    <button type="button" className="st-item" aria-pressed={category.id === chosenId} data-problem={[category, ...category.groups].some(node => broken.has(node.id)) || undefined} data-testid={`category-row-${category.id}`} onClick={() => {
      setChosenId(category.id); setOpen(''); setFresh('');
      if (window.matchMedia?.('(max-width: 700px)').matches) requestAnimationFrame(() => document.querySelector('[data-page=categories] [data-step="2"]')?.scrollIntoView({ block: 'start' }));
    }}>
      <span className="st-text"><b dir="auto">{shown(category, language, say)}</b>
        {inTree.has(category.id) && <small>{count(inTree.get(category.id)!.places.length, say)}</small>}
        {[category, ...category.groups].some(node => broken.has(node.id)) && <small>{say('Needs a name', 'يحتاج إلى اسم')}</small>}</span>
    </button>
  </li>)}</ul>;

  const unplaced = unplacedCount(list, choices);
  const before = currentList(published.categories, choices);
  const differs = stableText(draft.categories ?? []) !== stableText(published.categories ?? []);
  const what = differs ? changes(before, list, language) : [];
  const others = [...new Set((Object.keys(OTHER) as VenueSection[]).filter(section => stableText(draft[section] ?? null) !== stableText(published[section] ?? null)).map(section => say(...OTHER[section]!)))];
  const preview = inTree.get(chosenId) ?? tree[0];
  const byId = new Map(choices.map(choice => [choice.id, choice]));
  const thumbOf = (node: VenueCategoryGroup): Choice | undefined => node.places.map(ref => byId.get(ref)).find(Boolean);
  const names = (node: VenueCategoryGroup) => node.places.flatMap(ref => byId.get(ref)?.name[language] ?? []).join(say(', ', '، '));
  const act = (run: () => Promise<boolean>) => { if (!hold?.()) void run(); };

  return <div className="studio categories" data-testid="categories-tab" data-page="categories" dir={dir} lang={language}>
    <Step number={1} title={say('Choose a category', 'اختر فئة')}>
      <p className="sr-only" role="status" aria-live="polite" data-testid="category-moved">{order.announcement || hiddenOrder.announcement}</p>
      {rows(visible, order)}
      <p className="st-help">{say('Drag to change the order.', 'اسحب لتغيير الترتيب.')}</p>
      {hidden.length > 0 && <div className="st-group"><h4>{say('Hidden, no places yet', 'مخفية، لا أماكن فيها بعد')}</h4>{rows(hidden, hiddenOrder)}</div>}
      {list.length < LIMITS.categories && <button ref={add} type="button" className="st-btn" data-testid="category-add" onClick={() => {
        const id = newId(taken()); change(current => [...current, { id, name: { en: '', ar: '' }, places: [], groups: [] }]); setChosenId(id); setOpen(''); setFresh(id);
      }}>{say('Add a category', 'إضافة فئة')}</button>}
      {unplaced > 0 && <p className="st-help" data-testid="category-unplaced">{say(`Places in no category: ${unplaced}. Visitors find them by search.`, `أماكن بلا فئة: ${unplaced}. يجدها الزوار بالبحث.`)}</p>}
    </Step>

    <Step number={2} title={say('Change what you need', 'غيّر ما تريد')} reached={!!chosen}>
      {chosen && <div key={chosen.id} className="st-edit">
        <p className="sr-only" role="status" aria-live="polite">{groupOrder.announcement}</p>
        <Names node={chosen} say={say} problem={broken.has(chosen.id)} autoFocus={fresh === chosen.id} onName={name => patch(chosen.id, category => ({ ...category, name }))} />
        <div className="cg-part">
          <div className="cg-places"><b>{say('Places', 'الأماكن')}</b><span className="st-help">{count(inTree.get(chosen.id)?.places.length ?? 0, say)}</span>
            <button type="button" className="st-btn" aria-expanded={open === chosen.id} data-testid="category-places" onClick={() => setOpen(open === chosen.id ? '' : chosen.id)}>{open === chosen.id ? say('Done', 'تم') : say('Add or remove places', 'إضافة أو إزالة أماكن')}</button></div>
          {open === chosen.id && <PlacePicker language={language} choices={choices} drawing={drawing} chosen={new Set(chosen.places)}
            locked={new Map(chosen.groups.flatMap(group => group.places.map(ref => [ref, say(`in ${shown(group, language, say)}`, `في ${shown(group, language, say)}`)] as const)))}
            onChange={(ref, on) => patch(chosen.id, category => tick(category, ref, on))} />}
        </div>
        <div className="st-group"><h4>{say(`Groups inside ${shown(chosen, language, say)}`, `المجموعات داخل ${shown(chosen, language, say)}`)}</h4>
          <ul className="cg-list cg-groups">{chosen.groups.map(group => {
            const first = thumbOf(group);
            return <li key={group.id} {...groupOrder.item(group.id)}>
              <div className="cg-group">
                <Handle label={say(`Move ${shown(group, language, say)} with the arrow keys or by dragging`, `حرّك ${shown(group, language, say)} بالأسهم أو بالسحب`)} {...groupOrder.handle(group.id)} />
                {first ? <ChoiceThumb choice={first} drawing={drawing} /> : <span className="place-thumb thumb-map" aria-hidden="true" />}
                <span className="cg-text"><b><bdi>{shown(group, language, say)}</bdi> <bdi className="cg-other">{group.name[language === 'en' ? 'ar' : 'en']}</bdi></b>
                  <small>{names(group) || say('No places yet', 'لا أماكن بعد')}</small>{broken.has(group.id) && <small className="st-error">{say('Needs a name', 'يحتاج إلى اسم')}</small>}</span>
                <button type="button" className="st-btn" aria-expanded={open === group.id} data-testid={`category-group-${group.id}`} onClick={() => setOpen(open === group.id ? '' : group.id)}>{open === group.id ? say('Done', 'تم') : say('Change', 'تغيير')}</button>
              </div>
              {open === group.id && <div className="cg-part cg-inside">
                <Names node={group} say={say} problem={broken.has(group.id)} autoFocus={fresh === group.id} onName={name => patchGroup(chosen.id, group.id, item => ({ ...item, name }))} />
                <PlacePicker language={language} choices={choices} drawing={drawing} chosen={new Set(group.places)} onChange={(ref, on) => patchGroup(chosen.id, group.id, item => tick(item, ref, on))} />
                <Delete say={say} label={say('Delete this group', 'حذف هذه المجموعة')} question={say(`Delete "${shown(group, language, say)}"? Its places are not deleted.`, `حذف «${shown(group, language, say)}»؟ لن تُحذف أماكنها.`)}
                  onDelete={() => { patch(chosen.id, category => ({ ...category, groups: category.groups.filter(item => item.id !== group.id) })); setOpen(''); }} />
              </div>}
            </li>;
          })}</ul>
        </div>
        {chosen.groups.length < LIMITS.groups && <button type="button" className="st-btn" data-testid="category-add-group" onClick={() => {
          const id = newId(taken()); patch(chosen.id, category => ({ ...category, groups: [...category.groups, { id, name: { en: '', ar: '' }, places: [] }] })); setOpen(id); setFresh(id);
        }}>{say('Add a group', 'إضافة مجموعة')}</button>}
        <Delete say={say} label={say('Delete this category', 'حذف هذه الفئة')}
          question={`${say(`Delete "${shown(chosen, language, say)}"? The places are not deleted.`, `حذف «${shown(chosen, language, say)}»؟ لن تُحذف الأماكن.`)}${list.length === 1 ? say(' It is the last one: visitors will see the automatic list again.', ' إنها الأخيرة: سيرى الزوار القائمة التلقائية من جديد.') : ''}`}
          onDelete={() => { change(current => current.filter(category => category.id !== chosen.id)); setChosenId(''); setOpen(''); add.current?.focus(); }} />
      </div>}
    </Step>

    <Step number={3} title={say('Check and publish', 'راجع وانشر')} reached={!!chosen || venue.unsaved || venue.unpublished}>
      <div className="st-group"><h4>{say('What visitors see', 'ما يراه الزوار')}</h4></div>
      {/* The visitor's own row of categories (search/CategoryList.tsx); nothing in it can be pressed here. */}
      {onScreen && <div className="cg-preview" data-testid="category-preview" inert>
        <CategoryList language={language} items={tree} chosen={preview?.id ?? ''} onChoose={() => {}} />
        {preview?.children && <div className="cat-children">{[say('All', 'الكل'), ...preview.children.map(child => child.name[language])].map((label, index) => <button key={index} type="button" aria-pressed={index === 0}>{label}</button>)}</div>}
        <ul className="cg-sample">{preview?.places.slice(0, 3).map(place => <li key={place.id}><ChoiceThumb choice={place} drawing={drawing} /><span className="cg-text"><b dir="auto">{place.name[language]}</b><small><bdi>{place.code}</bdi></small></span></li>)}</ul>
      </div>}
      <Finish say={say} testid="category" changed={what} unsaved={venue.unsaved} unpublished={venue.unpublished} busy={venue.busy} onPublish={() => act(venue.publish)} onSave={() => act(venue.save)}>
        {others.length > 0 && <p className="st-warn" data-testid="category-others">{say(`Publish also sends your unpublished changes in: ${others.join(', ')}.`, `ينشر الزر أيضًا تغييراتك غير المنشورة في: ${others.join('، ')}.`)}</p>}
        {(problems.length > 0 || venue.error) && <div className="st-error" role="alert">
          <p>{say('Nothing was saved or published. Fix this first:', 'لم يُحفظ أو يُنشر شيء. أصلح هذا أولًا:')}</p>
          <ul>{problems.length ? [...new Set(problems.map(problem => problem.section === 'categories' && problem.field === 'name'
            ? say('Every category and group needs a name in English and Arabic.', 'كل فئة ومجموعة تحتاج إلى اسم بالإنجليزية والعربية.') : problem.message))].map(text => <li key={text} dir="auto">{text}</li>) : <li dir="auto">{venue.error}</li>}</ul>
        </div>}
      </Finish>
      {onScreen && <>
        <p className="st-status" role="status" aria-live="polite" data-testid="venue-status">{venue.status.split(' / ')[language === 'ar' ? 1 : 0] ?? venue.status}</p>
        {venue.unsaved && <p className="st-help" data-testid="venue-unsaved">{say('Not saved yet.', 'لم يُحفظ بعد.')}</p>}
        {!venue.unsaved && venue.unpublished && <p className="st-help" data-testid="venue-unpublished">{say('Saved, not published yet.', 'محفوظ ولم يُنشر بعد.')}</p>}
      </>}
    </Step>
  </div>;
}

export const categoriesTab: VenueTab = { id: 'categories', label: { en: 'Categories', ar: 'الفئات' }, ready: true, sections: ['categories'], steps: true, ownActions: true, Panel };
