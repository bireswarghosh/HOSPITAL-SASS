// Asserts the sidebar nav data itself. The nav hydrates on the client, so it is
// absent from SSR HTML and cannot be checked with curl; asserting the exported
// config plus the access rules covers the same ground deterministically.
import { sidebarSections } from '../src/components/shell/sidebar-nav'
import { canAccessItem, canAccessSection, isRouteActive } from '../src/components/shell/nav-access'
import type { PermissionMap } from '../src/lib/permissions'

let pass = 0
let fail = 0
const check = (c: boolean, m: string) => {
  c ? pass++ : fail++
  console.log((c ? '  PASS ' : '  FAIL ') + m)
}

// A superadmin sees everything, so this asserts the raw structure of the nav.
const superPerms: PermissionMap = {}
const isSuper = true

const visible = sidebarSections
  .filter((s) => canAccessSection(s, superPerms, isSuper))
  .map((s) => ({
    title: s.title,
    items: s.items.filter((i) => canAccessItem(i.permission, i.permissionAny, superPerms, isSuper)),
  }))
  .filter((s) => s.items.length > 0)

const allHrefs = visible.flatMap((s) => s.items.map((i) => i.href))
const allLabels = visible.flatMap((s) => s.items.map((i) => i.label))
const where = (href: string) => visible.filter((s) => s.items.some((i) => i.href === href)).map((s) => s.title)

console.log(`  ${visible.length} sections, ${allHrefs.length} links\n`)

console.log('== IVF Biodata Master ==')
check(
  where('/IVFBiodataMaster').length === 1,
  `linked exactly once, in [${where('/IVFBiodataMaster').join(', ')}]`,
)
check(where('/IVFBiodataMaster')[0] === 'Outdoor(OPD)', 'it sits under Outdoor(OPD) as in the legacy app')

console.log('\n== six links stay hidden from the sidebar ==')
for (const href of [
  '/cash-register',
  '/cash-register-list',
  '/cash-payment-register',
  '/date-wise-cash-register',
  '/staff-register',
  '/visit-type-group-wise-report',
]) {
  check(!allHrefs.includes(href), `${href} not in the nav (direct route still exists)`)
}

console.log('\n== Dr Rect is hidden in Outdoor(OPD) only ==')
// The kept Outdoor Report entry legitimately reuses this href under a different
// label, so assert placement rather than absence of the href.
const drSections = where('/dr-rect-visit-detail')
check(drSections.length === 1, `/dr-rect-visit-detail linked once, in [${drSections.join(', ')}]`)
check(drSections[0] === 'Outdoor Report', 'it lives under Outdoor Report, not Outdoor(OPD)')
check(allLabels.includes('Date Wise Doctor Wise Visit Detail'), 'Date Wise Doctor Wise Visit Detail kept')
const drLabels = visible
  .filter((s) => s.items.some((i) => i.href === '/dr-rect-visit-detail'))
  .flatMap((s) => s.items.filter((i) => i.href === '/dr-rect-visit-detail').map((i) => i.label))
check(
  drLabels.length === 1 && drLabels[0] === 'Date Wise Doctor Wise Visit Detail',
  `the surviving link is the Date Wise report, not a leftover Dr Rect entry (${JSON.stringify(drLabels)})`,
)
check(!/dr\s*rect/i.test(allLabels.join(' ')), 'no "Dr Rect" label left anywhere')

console.log('\n== route highlighting still works ==')
check(isRouteActive('/IVFBiodataMaster', '/IVFBiodataMaster'), 'exact match highlights')
check(isRouteActive('/IVFBiodataMaster/extra', '/IVFBiodataMaster'), 'nested path highlights')
check(!isRouteActive('/CaseEntry', '/IVFBiodataMaster'), 'unrelated route does not highlight')

console.log('\n== report routes that are linked but not yet built ==')
// The nav already points here, so a missing page shows up as the catch-all 404.
check(allHrefs.includes('/daterangebillother'), '/daterangebillother is linked in the nav')

console.log(`\n  ${pass} passed, ${fail} failed`)
process.exitCode = fail ? 1 : 0
