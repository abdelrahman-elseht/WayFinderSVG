# admin-floor-view.test.tsx failure (1 of 3 tests): not caused by the map-raster slice

Failing line: tests/integration/admin-floor-view.test.tsx:49, `getByRole('button', { name: 'Build source candidate' })` not found (admin editor rendered, button absent).

Evidence:
- `git grep "Build source candidate" HEAD -- apps` returns nothing: the label does not exist in any app file at HEAD either. Only tests (this test, tests/e2e/admin-editor.qa.spec.ts, floor-01-admin-editor.qa.spec.ts) still use it.
- No admin component imports FloorMap, RoomBlockPreview (only CmsEditor, a different test), mapBlocks or blockFootprint on this path; the slice edits do not touch the admin navigation editor.
- Admin files with uncommitted edits (AdminFloorView.tsx, NavigationEditor.tsx, editor-model.ts, css) belong to the user's separate work. The failure is test/UI label drift (button renamed or removed in NavigationEditor).
Action: none in this slice; the test expectation or label needs updating by whoever owns the admin editor.
