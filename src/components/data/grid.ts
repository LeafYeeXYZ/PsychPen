import { ClientSideRowModelModule, ModuleRegistry, themeQuartz } from 'ag-grid-community'

ModuleRegistry.registerModules([ClientSideRowModelModule])
const gridTheme = themeQuartz.withParams({
  fontFamily: 'var(--font-sans)',
  borderRadius: 0,
  wrapperBorderRadius: 0,
  headerHeight: 40,
  rowHeight: 35,
  headerFontWeight: 700,
  accentColor: 'var(--accent)',
  foregroundColor: 'var(--line)',
  backgroundColor: 'var(--surface)',
  borderColor: 'var(--rule)',
  headerBackgroundColor: 'var(--soft)',
  rowHoverColor: 'var(--soft)',
  wrapperBorder: { color: 'var(--line)' },
  columnBorder: true,
})
export { gridTheme }
