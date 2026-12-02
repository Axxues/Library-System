import {
  BookOpen,
  ClipboardList,
  LogIn,
  Printer,
  QrCode,
  ScanLine,
  ShieldCheck,
  Undo2,
  Users,
} from 'lucide-react';
import { PageHeader } from '../components/ui/page-header.jsx';
import { Panel, PanelHeader } from '../components/ui/panel.jsx';
import { Button } from '../components/ui/button.jsx';

const SECTIONS = [
  {
    id: 'shift-start',
    title: 'Start of shift',
    subtitle: 'Sign in, read the notices, and prove the station before the doors open.',
    icon: LogIn,
    steps: [
      'Sign in with your staff username and password. If two-factor is on, finish with the six-digit code from your authenticator app.',
      'The theme switch sits beside the library wordmark and remembers your choice between shifts.',
      'Check the bell in the header before serving. "Needs your action" lists overdue copies, loans due today, copies marked damaged, staff accounts without two-factor, and an incomplete profile. Below it is the recent circulation activity, newest first.',
      'Use Mark all read to clear the badge once you have worked through the list. The items themselves are read live from the catalogue and the circulation log, so they clear when the underlying record does.',
      'Confirm the Dual-QR station reads Station online and that the camera panel opens before the first borrower arrives.',
    ],
    tip: 'The public kiosk at /lookup runs without staff sign-in — it is the catalog terminal for visitors.',
  },
  {
    id: 'checkout',
    title: 'Check out books',
    subtitle: 'Patron card first, copies second, authorization last.',
    icon: QrCode,
    steps: [
      'Open the Dual-QR station and scan or type the borrower card code, for example P-0001.',
      'Stage each copy by scanning its barcode (B-COPY-001) or picking the title from the search results.',
      'Review the borrower card and batch queue in the summary panel.',
      'Choose Complete checkout; the receipt panel prints the loan slip.',
    ],
    tip: 'A member may hold three open loans at once — the station refuses a fourth copy until one comes back.',
  },
  {
    id: 'returns',
    title: 'Take a return',
    subtitle: 'Close the loan, then judge the condition of the copy.',
    icon: Undo2,
    steps: [
      'Stage the returned copy on the Dual-QR station and choose Return in the authorization step.',
      'Check the cover before the copy leaves the desk. Condition is recorded as Good, Worn, or Damaged with a short note.',
      'Damaged copies go to the repair shelf and out of the lending pool.',
      'For a single item, the desk dashboard overdue queue and the Loans table both offer one-click check-in.',
    ],
    tip: 'A returned copy shows Available in the catalog as soon as the transaction is authorized.',
  },
  {
    id: 'scanning',
    title: 'When a scan fails',
    subtitle: 'Camera, typed codes, and the cases the station refuses.',
    icon: ScanLine,
    steps: [
      'Grant camera access when the station asks; the video panel appears once the sensor is ready.',
      'Without a camera, type the code into the manual field — the station accepts the same codes.',
      'Codes keep their dash and ignore case: P-0001 for patrons, B-COPY-001 for copies.',
      'A copy already on loan cannot be staged twice; the queue marks the duplicate instead of adding it.',
    ],
  },
  {
    id: 'catalog',
    title: 'Catalog intake',
    subtitle: 'One title in, a labelled copy for every shelf slot out.',
    icon: BookOpen,
    steps: [
      'Open Catalog → Add book to register a new title.',
      'Enter title, author(s), and genre, then add the shelf classification when the copy is classed.',
      'Set the number of physical copies (1–50); each copy is minted with its own code and QR label.',
      'Print the label sheet and adhere it inside the cover or on the spine before shelving.',
    ],
    tip: 'The catalog preview shows how the title and cover will appear to borrowers.',
  },
  {
    id: 'members',
    title: 'Register a patron',
    subtitle: 'Identity, contact, address — then the card and its QR pass.',
    icon: Users,
    steps: [
      'Open Patrons → Register and complete the identity, contact, and address blocks.',
      'Attach a photo when the branch issues photo passes.',
      'Save to mint the patron code and QR, then print the member card from the preview panel.',
    ],
    tip: 'Search the directory by name, patron code, or contact to find a card mid-shift.',
  },
  {
    id: 'loans',
    title: 'Track loans and overdue items',
    subtitle: 'The activity log, the overdue tab, and the Monday sweep.',
    icon: ClipboardList,
    steps: [
      'Loans lists every record under All, Active, and Overdue tabs with live counts.',
      'Search by patron, title, or barcode, then open a row for the full timeline.',
      'The detail drawer shows the due date and the return action; overdue rows carry the day count.',
    ],
    tip: 'Run the overdue sweep each Monday before opening and log reminder calls in the patron record.',
  },
  {
    id: 'account',
    title: 'Account and security',
    subtitle: 'Your record, your password, and the authenticator app.',
    icon: ShieldCheck,
    steps: [
      'Profile holds your personnel record; Settings holds your password and two-factor authentication.',
      'Two-factor works with any authenticator app; turning it off asks for your current password.',
      'Sign out from the staff menu at the right of the header when you leave the desk.',
    ],
  },
];

export default function Manual() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 text-ink">
      <PageHeader
        context="Staff handbook"
        title="User manual"
        description="How the desk dashboard, Dual-QR station, catalog, and borrower records fit together — written for the staff who run them."
        actions={
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden="true" />
            Print
          </Button>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Manual sections" className="hidden lg:sticky lg:top-4 lg:block">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            On this page
          </p>
          <ul className="mt-2 space-y-0.5">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="block rounded-md px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-5">
          {SECTIONS.map(({ id, title, subtitle, icon, steps, tip }) => (
            <Panel key={id} id={id} className="scroll-mt-20">
              <PanelHeader icon={icon} title={title} subtitle={subtitle} />
              <ol className="mt-4 space-y-2.5">
                {steps.map((step, index) => (
                  <li key={step} className="flex gap-3 text-sm leading-relaxed text-ink-muted">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft font-sans text-[10px] font-semibold text-accent-ink"
                    >
                      {index + 1}
                    </span>
                    <span className="min-w-0">{step}</span>
                  </li>
                ))}
              </ol>
              {tip && (
                <p className="mt-4 rounded-lg border border-line bg-surface-subtle/70 px-3 py-2 text-xs leading-relaxed text-ink-muted">
                  {tip}
                </p>
              )}
            </Panel>
          ))}
        </div>
      </div>
    </div>
  );
}