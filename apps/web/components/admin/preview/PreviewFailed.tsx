/** A draft that cannot be read is said in words. The published map is never shown in its place (D169). */
export function PreviewFailed() {
  return <main style={{ padding: 24, fontSize: 18, lineHeight: 1.6 }} data-testid="preview-failed">
    <p role="alert">The preview could not be loaded, so nothing is shown. Close it and try again.</p>
    <p role="alert" lang="ar" dir="rtl">تعذّر تحميل المعاينة، لذلك لا يُعرض شيء. أغلقها وحاول مرة أخرى.</p>
  </main>;
}
