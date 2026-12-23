'use client';
// Owns: the "Categories" tab of the CMS (D163) in three steps: choose a category (and order them); change its names, places and groups, or delete it;
// check what visitors will see and publish. One interface language at a time, both names side by side.
// Does not own: the draft, saving and publishing (../venue-cms.tsx), the rules (lib/venue/categories.ts), the pure edits (../categories/categories-model.ts),
// choosing places (../categories/PlacePicker.tsx), ordering (../../useReorder.ts) or the visitor's tree (lib/place-categories.ts).
// Tests: tests/integration/cms-categories-tab.test.tsx
import { useContext, useId, useMemo, useRef, useState } from 'react';
import { ChevronRight, GripVertical } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection } from '@wayfinding/i18n';
import { categoryTree } from '../../../../lib/place-categories';
import { LIMITS, newId, stableText, type VenueCategory, type VenueCategoryGroup, type VenueSection } from '../../../../lib/venue';
import { LanguageSwitch } from '../../../language/LanguageSwitch';
import { useReorder } from '../../useReorder';
import { StudioChoice } from '../../studio/language';
import { changes, currentList, moveTo, placeChoices, pruned, unplacedCount, type Choice } from '../categories/categories-model';
import { ChoiceThumb, PlacePicker } from '../categories/PlacePicker';
import type { VenueTab } from '../venue-tab';
import { useVenueCms } from '../venue-cms';
import '../../../search/search.css';
import './categories-tab.css';

type Say = (en: string, ar: string) => string;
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
  const id = useId();
  return <div className="cg-names">
    {(['en', 'ar'] as const).map(language => <div key={language} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <label htmlFor={`${id}-${language}`} lang={language}>{language === 'en' ? 'Name (English)' : 'الاسم (بالعربية)'}</label>
      <input id={`${id}-${language}`} lang={language} autoFocus={autoFocus && language === 'en'} maxLength={LIMITS.name} value={node.name[language]} data-testid={`category-name-${language}`} aria-invalid={problem && !node.name[language].trim()} onChange={event => onName({ ...node.name, [language]: event.target.value })} />
    </div>)}
    {problem && <p className="cg-error" role="alert">{say('Write the name in English and Arabic.', 'اكتب الاسم بالإنجليزية والعربية.')}</p>}
  </div>;
}

/** One line that opens into the question, so nothing is deleted by one press. */
function Delete({ label, question, say, onDelete }: { label: string; question: string; say: Say; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className="cg-delete">
    <button type="button" className="cg-line" aria-expanded={open} data-testid="category-delete" onClick={() => setOpen(!open)}><ChevronRight aria-hidden="true" />{label}</button>
    {open && <div role="group" aria-label={label}><p>{question}</p>
      <button type="button" className="cg-btn" data-danger="" data-testid="category-delete-confirm" onClick={onDelete}>{say('Delete', 'حذف')}</button>
      <button type="button" className="cg-btn" autoFocus onClick={() => setOpen(false)}>{say('Keep it', 'الإبقاء عليه')}</button>
    </div>}
  </div>;
}

function Step({ number, title, reached, children }: { number: number; title: string; reached: boolean; children: React.ReactNode }) {
  return <section className="cg-step" data-step={number} data-reached={reached || undefined}>
    <h3><span aria-hidden="true">{number}</span>{title}</h3>{reached && children}
  </section>;
}

function Panel({ hold }: { /** True when the studio holds saving back (CmsEditor.tsx). */ hold?: () => boolean }) {
  const venue = useVenueCms(); const { draft, published, rooms, drawing, edit, problems } = venue;
  // In the studio the switch is in its header; a page on its own keeps one.
  const studio = useContext(StudioChoice); const alone = useState<Language>('en'); const [language, setLanguage] = studio ?? alone; const dir = getDirection(language);
  const say: Say = (en, ar) => language === 'ar' ? ar : en;
  const [chosenId, setChosenId] = useState(''); const [open, setOpen] = useState(''); const [fresh, setFresh] = useState(''); const [touched, setTouched] = useState(false);
  const add = useRef<HTMLButtonElement>(null);
  const choices = useMemo(() => placeChoices(draft, rooms, drawing), [draft, rooms, drawing]);
  const known = useMemo(() => new Set([...Object.values(rooms).flat().map(room => room.id), ...choices.map(choice => choice.id), ...draft.points.map(point => `point:${point.id}`)]), [rooms, choices, draft.points]);
  const list = currentList(draft.categories, choices);
  const tree = categoryTree(choices, list);
  const inTree = new Map(tree.map(node => [node.id, node]));
  const chosen = list.find(category => category.id === chosenId);

  const change = (update: (current: VenueCategory[]) => VenueCategory[]) => { setTouched(true); edit('categories', current => pruned(update(currentList(current, choices)), known)); };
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
    <button type="button" className="cg-row" aria-pressed={category.id === chosenId} data-testid={`category-row-${category.id}`} onClick={() => { setChosenId(category.id); setOpen(''); setFresh(''); }}>
      <strong dir="auto">{shown(category, language, say)}</strong>
      {inTree.has(category.id) && <small>{count(inTree.get(category.id)!.places.length, say)}</small>}
      {[category, ...category.groups].some(node => broken.has(node.id)) && <small className="cg-error">{say('Needs a name', 'يحتاج إلى اسم')}</small>}
    </button>
  </li>)}</ul>;

  const unplaced = unplacedCount(list, choices);
  const before = currentList(published.categories, choices);
  const differs = stableText(draft.categories ?? []) !== stableText(published.categories ?? []);
  const reached = differs || (touched && venue.unsaved);
  const what = reached ? changes(before, list, language) : [];
  const others = [...new Set((Object.keys(OTHER) as VenueSection[]).filter(section => stableText(draft[section]) !== stableText(published[section])).map(section => say(...OTHER[section]!)))];
  const preview = inTree.get(chosenId) ?? tree[0];
  const byId = new Map(choices.map(choice => [choice.id, choice]));
  const thumbOf = (node: VenueCategoryGroup): Choice | undefined => node.places.map(ref => byId.get(ref)).find(Boolean);
  const names = (node: VenueCategoryGroup) => node.places.flatMap(ref => byId.get(ref)?.name[language] ?? []).join(say(', ', '، '));

  return <div className="categories" data-testid="categories-tab" dir={dir} lang={language}>
    <header>
      <div><h2>{chosen ? say('Edit a category', 'تعديل فئة') : say('Categories', 'الفئات')}</h2><p>{say('Visitors use categories to find a place.', 'يستخدم الزوار الفئات للعثور على مكان.')}</p></div>
      {!studio && <LanguageSwitch language={language} onChange={setLanguage} />}
    </header>
    <p className="sr-only" role="status" aria-live="polite" data-testid="category-moved">{order.announcement || hiddenOrder.announcement}</p>
    <p className="sr-only" role="status" aria-live="polite">{groupOrder.announcement}</p>

    <Step number={1} title={say('Choose a category', 'اختر فئة')} reached>
      {rows(visible, order)}
      <p className="cg-help">{say('Drag to change the order.', 'اسحب لتغيير الترتيب.')}</p>
      {hidden.length > 0 && <><h4>{say('Hidden, no places yet', 'مخفية، لا أماكن فيها بعد')}</h4>{rows(hidden, hiddenOrder)}</>}
      {list.length < LIMITS.categories && <button ref={add} type="button" className="cg-btn" data-testid="category-add" onClick={() => {
        const id = newId(taken()); change(current => [...current, { id, name: { en: '', ar: '' }, places: [], groups: [] }]); setChosenId(id); setOpen(''); setFresh(id);
      }}>{say('Add a category', 'إضافة فئة')}</button>}
      {unplaced > 0 && <p className="cg-help" data-testid="category-unplaced">{say(`Places in no category: ${unplaced}. Visitors find them by search.`, `أماكن بلا فئة: ${unplaced}. يجدها الزوار بالبحث.`)}</p>}
    </Step>

    <Step number={2} title={say('Change what you need', 'غيّر ما تريد')} reached={!!chosen}>
      {chosen && <div key={chosen.id} className="cg-edit">
        <Names node={chosen} say={say} problem={broken.has(chosen.id)} autoFocus={fresh === chosen.id} onName={name => patch(chosen.id, category => ({ ...category, name }))} />
        <div className="cg-part">
          <button type="button" className="cg-line" aria-expanded={open === chosen.id} data-testid="category-places" onClick={() => setOpen(open === chosen.id ? '' : chosen.id)}>
            <span>{say('Places', 'الأماكن')}</span><small>{count(inTree.get(chosen.id)?.places.length ?? 0, say)}</small><span className="cg-btn">{open === chosen.id ? say('Done', 'تم') : say('Change', 'تغيير')}</span>
          </button>
          {open === chosen.id && <PlacePicker language={language} choices={choices} drawing={drawing} chosen={new Set(chosen.places)}
            locked={new Map(chosen.groups.flatMap(group => group.places.map(ref => [ref, say(`in ${shown(group, language, say)}`, `في ${shown(group, language, say)}`)] as const)))}
            onChange={(ref, on) => patch(chosen.id, category => tick(category, ref, on))} />}
        </div>
        <h4>{say(`Groups inside ${shown(chosen, language, say)}`, `المجموعات داخل ${shown(chosen, language, say)}`)}</h4>
        <ul className="cg-list cg-groups">{chosen.groups.map(group => {
          const first = thumbOf(group);
          return <li key={group.id} {...groupOrder.item(group.id)}>
            <div className="cg-group">
              <Handle label={say(`Move ${shown(group, language, say)} with the arrow keys or by dragging`, `حرّك ${shown(group, language, say)} بالأسهم أو بالسحب`)} {...groupOrder.handle(group.id)} />
              {first ? <ChoiceThumb choice={first} drawing={drawing} /> : <span className="place-thumb thumb-map" aria-hidden="true" />}
              <span className="cg-text"><strong><bdi>{shown(group, language, say)}</bdi> <bdi className="cg-other">{group.name[language === 'en' ? 'ar' : 'en']}</bdi></strong>
                <small>{names(group) || say('No places yet', 'لا أماكن بعد')}</small>{broken.has(group.id) && <small className="cg-error">{say('Needs a name', 'يحتاج إلى اسم')}</small>}</span>
              <button type="button" className="cg-btn" aria-expanded={open === group.id} data-testid={`category-group-${group.id}`} onClick={() => setOpen(open === group.id ? '' : group.id)}>{open === group.id ? say('Done', 'تم') : say('Change', 'تغيير')}</button>
            </div>
            {open === group.id && <div className="cg-part">
              <Names node={group} say={say} problem={broken.has(group.id)} autoFocus={fresh === group.id} onName={name => patchGroup(chosen.id, group.id, item => ({ ...item, name }))} />
              <PlacePicker language={language} choices={choices} drawing={drawing} chosen={new Set(group.places)} onChange={(ref, on) => patchGroup(chosen.id, group.id, item => tick(item, ref, on))} />
              <Delete say={say} label={say('Delete this group', 'حذف هذه المجموعة')} question={say(`Delete "${shown(group, language, say)}"? Its places are not deleted.`, `حذف «${shown(group, language, say)}»؟ لن تُحذف أماكنها.`)}
                onDelete={() => { patch(chosen.id, category => ({ ...category, groups: category.groups.filter(item => item.id !== group.id) })); setOpen(''); }} />
            </div>}
          </li>;
        })}</ul>
        {chosen.groups.length < LIMITS.groups && <button type="button" className="cg-btn" data-testid="category-add-group" onClick={() => {
          const id = newId(taken()); patch(chosen.id, category => ({ ...category, groups: [...category.groups, { id, name: { en: '', ar: '' }, places: [] }] })); setOpen(id); setFresh(id);
        }}>{say('Add a group', 'إضافة مجموعة')}</button>}
        <Delete say={say} label={say('Delete this category', 'حذف هذه الفئة')}
          question={`${say(`Delete "${shown(chosen, language, say)}"? The places are not deleted.`, `حذف «${shown(chosen, language, say)}»؟ لن تُحذف الأماكن.`)}${list.length === 1 ? say(' It is the last one: visitors will see the automatic list again.', ' إنها الأخيرة: سيرى الزوار القائمة التلقائية من جديد.') : ''}`}
          onDelete={() => { change(current => current.filter(category => category.id !== chosen.id)); setChosenId(''); setOpen(''); add.current?.focus(); }} />
      </div>}
    </Step>

    <Step number={3} title={say('Check and publish', 'راجع وانشر')} reached={!!reached}>
      <h4>{say('What visitors see', 'ما يراه الزوار')}</h4>
      <div className="cg-preview" data-testid="category-preview">
        <ul className="cg-chips">{tree.map(node => <li key={node.id} data-on={node.id === preview?.id || undefined} dir="auto">{node.name[language]}</li>)}</ul>
        {preview?.children && <ul className="cg-chips">{[say('All', 'الكل'), ...preview.children.map(child => child.name[language])].map((label, index) => <li key={index} data-on={index === 0 || undefined} dir="auto">{label}</li>)}</ul>}
        <ul className="cg-sample">{preview?.places.slice(0, 3).map(place => <li key={place.id}><ChoiceThumb choice={place} drawing={drawing} /><span className="cg-text"><strong dir="auto">{place.name[language]}</strong><small><bdi>{place.code}</bdi></small></span></li>)}</ul>
      </div>
      {what.length > 0 && <p data-testid="category-changes"><strong>{say('You changed:', 'غيّرت:')}</strong> {what.join(say('; ', '؛ '))}.</p>}
      {others.length > 0 && <p className="cg-warn" data-testid="category-others">{say(`Publish also sends your unpublished changes in: ${others.join(', ')}.`, `ينشر الزر أيضًا تغييراتك غير المنشورة في: ${others.join('، ')}.`)}</p>}
      {problems.length > 0 && <div className="cg-error" role="alert"><p>{say('Nothing was published. Fix this first:', 'لم يُنشر شيء. أصلح هذا أولًا:')}</p><ul>{[...new Set(problems.map(problem => problem.section === 'categories' && problem.field === 'name'
        ? say('Every category and group needs a name in English and Arabic.', 'كل فئة ومجموعة تحتاج إلى اسم بالإنجليزية والعربية.') : problem.message))].map(text => <li key={text} dir="auto">{text}</li>)}</ul></div>}
      {venue.error && !problems.length && <p className="cg-error" role="alert" dir="auto">{venue.error}</p>}
      {venue.unpublished && <button type="button" className="cg-publish" disabled={venue.busy} data-testid="category-publish" onClick={() => { if (!hold?.()) void venue.publish(); }}>{say('Publish', 'نشر')}</button>}
      {venue.unsaved && <button type="button" className="cg-later" disabled={venue.busy} data-testid="category-save" onClick={() => { if (!hold?.()) void venue.save(); }}>{say('Save for later', 'احفظ لوقت لاحق')}</button>}
    </Step>
  </div>;
}

export const categoriesTab: VenueTab = { id: 'categories', label: { en: 'Categories', ar: 'الفئات' }, ready: true, sections: ['categories'], ownActions: true, Panel };
