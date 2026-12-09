// Mock CEdX service catalog. It mirrors the Main Menu in the Figma design
// ("02 — Proposed Interface"). Every leaf is a service page that opens at
// /service.html?page=<id>. All entries are made-up prototype data.

const leaf = (id, title, extra = {}) => ({ id, title, ...extra });
const category = (id, title, children) => ({ id, title, children });

export const MENU = [
  leaf('dashboard', 'Dashboard', { href: '/' }),
  category('my-information', 'My Information', [
    leaf('student-profile', 'Student Profile'),
    leaf('credit-point', 'Credit Point'),
    leaf('billing-information', 'Billing Information'),
  ]),
  category('my-learning', 'My Learning', [
    leaf('class-schedule', 'Class Schedule'),
    leaf('attendance', 'Attendance'),
    leaf('study-plan', 'Study Plan'),
    leaf('grades', 'Grades'),
  ]),
  category('my-activity', 'My Activity', [
    leaf('survey', 'Survey'),
    category('oweek', 'Oweek', [
      leaf('oweek-schedule', 'Oweek Schedule'),
      leaf('oweek-assignment', 'Oweek Assignment'),
    ]),
    category('student-organization', 'Student Organization', [
      leaf('organization-registration', 'Organization Registration'),
      leaf('my-organization', 'My Organization'),
    ]),
    category('activity-credit-point', 'Credit Point', [
      leaf('credit-point-submission', 'Credit Point Submission'),
      leaf('credit-point-history', 'Credit Point History'),
    ]),
    category('uc-ventures', 'UC Ventures', [
      leaf('business-registration', 'Business Registration'),
      leaf('business-mentoring', 'Business Mentoring'),
    ]),
    category('event', 'Event', [
      leaf('event-registration', 'Event Registration'),
      leaf('my-events', 'My Events'),
    ]),
    leaf('my-final-project', 'My Final Project'),
    category('library', 'Library', [
      leaf('online-catalog', 'Online Catalog'),
      leaf('library-loan-history', 'Loan History'),
    ]),
    category('my-internship', 'My Internship', [
      leaf('internship-registration', 'Internship Registration'),
      leaf('internship-logbook', 'Internship Logbook'),
    ]),
    leaf('graduate-profile', 'Graduate Profile'),
    leaf('judicium-registration', 'Judicium Registration'),
    category('mentor', 'Mentor', [
      leaf('mentoring-schedule', 'Mentoring Schedule'),
      leaf('mentoring-report', 'Mentoring Report'),
    ]),
    category('competition', 'Competition', [
      leaf('competition-registration', 'Competition Registration'),
      leaf('competition-history', 'Competition History'),
    ]),
    category('ukm-club', 'UKM & CLUB', [
      leaf('ukm-club-registration', 'UKM & CLUB Registration', {
        panelTitle: 'MY UKM/CLUB DATA',
        template: 'ukm-club-registration',
      }),
      leaf('ukm-club-attendance', 'UKM/CLUB Attendance for Committee'),
    ]),
    category('beasiswa-ekonomi-berprestasi', 'Beasiswa Ekonomi Berprestasi', [
      leaf('scholarship-application', 'Scholarship Application'),
      leaf('scholarship-status', 'Scholarship Status'),
    ]),
    leaf('counseling-appointment', 'Counseling Appointment'),
    category('student-assistant', 'Student Assistant', [
      leaf('student-assistant-registration', 'Student Assistant Registration'),
      leaf('student-assistant-logbook', 'Student Assistant Logbook'),
    ]),
    leaf('executive-professional-internship', 'Executive Internship & Professional Internship'),
    category('career-center', 'Career Center', [
      leaf('job-vacancies', 'Job Vacancies'),
      leaf('career-consultation', 'Career Consultation'),
    ]),
    category('international-office', 'International Office', [
      leaf('exchange-program', 'Exchange Program'),
      leaf('international-summer-program', 'International Summer Program'),
    ]),
    category('student-international', 'Student International', [
      leaf('visa-and-permit', 'Visa and Permit'),
      leaf('buddy-program', 'Buddy Program'),
    ]),
    category('certification-program', 'Certification Program', [
      leaf('certification-registration', 'Certification Registration'),
      leaf('my-certificates', 'My Certificates'),
    ]),
    leaf('english-proficiency-test', 'Upload English Proficiency Test Result'),
    category('request-document', 'Request Document', [
      leaf('active-student-letter', 'Active Student Letter'),
      leaf('recommendation-letter', 'Recommendation Letter'),
    ]),
  ]),
];

/** Link to a service page. The id is URL-encoded, so it can't break the URL. */
export function pageHref(id) {
  return `/service.html?page=${encodeURIComponent(id)}`;
}

// Flatten the menu into id → page. `trail` holds the titles of the menu
// groups above the page, e.g. ['My Activity', 'Library'].
function collectPages(nodes, trail, pages) {
  for (const node of nodes) {
    if (node.children) {
      collectPages(node.children, [...trail, node.title], pages);
    } else if (!node.href) {
      if (pages.has(node.id)) throw new Error(`Duplicate catalog id: ${node.id}`);
      pages.set(node.id, Object.freeze({ ...node, trail: Object.freeze(trail) }));
    }
  }
  return pages;
}

/** Every service page, keyed by id. A Map, so ids like "__proto__" are just keys. */
export const PAGES = collectPages(MENU, [], new Map());

export function findPage(id) {
  return typeof id === 'string' ? PAGES.get(id) ?? null : null;
}

export function isKnownPage(id) {
  return typeof id === 'string' && PAGES.has(id);
}

/** "My Activity > Library > Online Catalog" */
export function pagePath(page) {
  return [...page.trail, page.title].join(' > ');
}
