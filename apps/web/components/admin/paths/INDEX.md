# components/admin/paths

The parts of the map paths editor (`/admin`, D170). The screen itself is `../NavigationEditor.tsx`.

- `usePathsModel.ts`: state and editing logic: drafts, undo, drawing, check, save, publish, keys.
- `PathsCanvas.tsx`, `Architecture.tsx`: the map (never mirrored).
- `JobPanels.tsx`: step 2 of each job.
- `ExactPanel.tsx`: "Exact position and details".
- `CheckStep.tsx`: step 3: check, trial walk, report, Publish, Save for later, the optional Preview.
- `ExpertTools.tsx`: "Saved drafts", "Show on the map", "Expert tools".
- `SourceEvidencePicker.tsx`, `fields.tsx`: evidence for a change; a number applied on Enter or leaving; closed groups.
- `words.ts`: job, floor, layer and tool names in English and Arabic.
