
import { GradingSettings } from '@/components/grading/grading-settings';
import { LecturerGradebook } from '@/components/grading/gradebook';
import { MyGrades } from '@/components/grading/my-grades';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import type { RoleSlug } from '@/lib/demo-data';

import { RoleOverview } from '@/components/portal/role-overview';
import { StudentOverview } from '@/components/student/student-overview';
import { LecturerOverview } from '@/components/lecturer/lecturer-overview';

import { StudentCourses } from '@/components/student/student-courses';
import { LecturerCourses } from '@/components/lecturer/lecturer-courses';
import { LecturerMaterials } from '@/components/lecturer/lecturer-materials';
import {
  LecturerLiveClasses,
  LecturerStudents,
  LecturerProfile,
} from '@/components/lecturer/lecturer-pages';
import {
  LecturerAssignments,
  LecturerQuizzes,
  LecturerMarking,
} from '@/components/lecturer/lecturer-assessments';
import {
  LecturerAnnouncements,
} from '@/components/lecturer/lecturer-communications';

import { LearningContent } from '@/components/portal/learning-content';
import { AccountContent } from '@/components/portal/account-content';
import { ManagementContent } from '@/components/portal/management-content';
import { SystemAdminUsers } from '@/components/portal/system-admin-users';

import {
  CoursesManager,
  ProgrammesManager,
} from '@/components/system-admin/academic-definitions';

import {
  HopCoursesManager,
  HopProgrammesManager,
} from '@/components/head-of-programs/academic-offerings';

import { WorkflowWorkspace } from '@/components/portal/workflow-workspace';
import { AdmissionsWorkspace } from '@/components/portal/admissions-workspace';
import { IntakeManagementWorkspace } from '@/components/portal/intake-management-workspace';
import { FeeAccountsWorkspace } from '@/components/portal/fee-accounts-workspace';
import { ReceiptsWorkspace } from '@/components/portal/receipts-workspace';
import { PaymentsWorkspace } from '@/components/portal/payments-workspace';
import { BalancesWorkspace } from '@/components/portal/balances-workspace';
import { ReportsWorkspace } from '@/components/portal/reports-workspace';
import { DocumentsWorkspace } from '@/components/portal/documents-workspace';
import { FinanceAnnouncementsWorkspace } from '@/components/portal/finance-announcements-workspace';
import { MailerWorkspace } from '@/components/portal/mailer-workspace';
import { ResultsPublicationWorkspace } from '@/components/portal/results-publication-workspace';
import { SecretariatOperationsWorkspace } from '@/components/portal/secretariat-operations-workspace';
import { RequisitionWorkspace } from '@/components/portal/requisition-workspace';
import { ArchiveWorkspace } from '@/components/portal/archive-workspace';
import { SecretariatReports } from '@/components/portal/secretariat-reports';
import { AdministrationReports } from '@/components/portal/administration-reports';
import { CommunicationsWorkspace } from '@/components/portal/communications-workspace';
import { NotificationsWorkspace } from '@/components/portal/notifications-workspace';
import { SecretariatDashboard } from '@/components/portal/secretariat-dashboard';
import { StudentManagementWorkspace } from '@/components/portal/student-management-workspace';
import { UserProfileWorkspace } from '@/components/portal/user-profile-workspace';
import {
  FinanceBalancesWorkspace,
  FinanceDashboardWorkspace,
  FinanceDocumentsWorkspace,
  FinanceReceiptsWorkspace,
  FinanceReportsWorkspace,
} from '@/components/portal/finance-workspaces';

import {
  StudentAssessments,
  StudentFinance,
  StudentResults,
} from '@/components/student/student-experience';

import { DemoSwitch, EmptyState } from '@/components/learning/shared';
import { TimetableBuilder } from '@/components/timetable/timetable-builder';
import { MyTimetable } from '@/components/timetable/my-timetable';
import { LiveAssessmentApprovals, LiveLecturerAssessments } from '@/components/assessments/staff-assessments';
import { LiveStudentQuizzes } from '@/components/assessments/student-assessments';
import {
  LiveLecturerAssignments,
  LiveLecturerCourses,
  LiveLecturerLiveClasses,
  LiveLecturerMarking,
  LiveLecturerMaterials,
  LiveLecturerStudents,
} from '@/components/learning/lecturer-live';
import {
  LiveStudentAssessments,
  LiveStudentCourses,
  LiveStudentLearningSpace,
} from '@/components/learning/student-live';
import { HopEnrolmentMonitoring, HopLecturersWorkspace } from '@/components/learning/hop-live';
import { SystemAdminOverview } from '@/components/system-admin/admin-overview';
import { StaffManagementLive } from '@/components/system-admin/admin-people';
import { AuditTrailLive, SecuritySessionsLive } from '@/components/system-admin/admin-security';
import { BackupsLive, IntegrationsLive, SystemSettingsLive } from '@/components/system-admin/admin-platform';
import { ExternalMailer } from '@/components/portal/external-mailer';
import { SystemReportsLive } from '@/components/system-admin/admin-reports';
import { AcademicYearsWorkspace } from '@/components/academic-years/academic-years-workspace';
import { StudentAcademicYears } from '@/components/academic-years/student-academic-years';

import { supportsLearningContent } from '@/lib/learning-routing';
import { supportsAccountContent } from '@/lib/account-routing';
import { supportsManagementContent } from '@/lib/management-routing';
import { supportsWorkflow } from '@/lib/workflow-routing';

export function PortalSection({
  role,
  section,
}: {
  role: RoleSlug;
  section: string;
}) {
  // General role overview.
  if (section === 'Overview') {
    return role === 'student' ? (
      <StudentOverview />
    ) : role === 'lecturer' ? (
      <LecturerOverview />
    ) : role === 'system-admin' ? (
      <DemoSwitch demo={<RoleOverview role={role} />} live={<SystemAdminOverview />} />
    ) : (
      <RoleOverview role={role} />
    );
  }

  if (role === 'secretariat' && section === 'Dashboard') {
    return <SecretariatDashboard />;
  }

  if (role === 'finance' && ['Dashboard', 'Overview'].includes(section)) {
    return <FinanceDashboardWorkspace />;
  }

  if (role === 'secretariat' && section === 'Manage Students') {
    return <StudentManagementWorkspace />;
  }

  if (role === 'secretariat' && section === 'Results Publication') {
    return <ResultsPublicationWorkspace />;
  }

  if (role === 'secretariat' && section === 'Operations') {
    return <SecretariatOperationsWorkspace />;
  }

  if (section === 'Mailer') {
    return <MailerWorkspace role={role} />;
  }

  if (section === 'My Profile') {
    return <UserProfileWorkspace />;
  }

  // Student workspace.
  // Signed-in users get live data; demo mode keeps the illustrative screens.
  if (role === 'student' && section === 'My Courses') {
    return <DemoSwitch demo={<StudentCourses />} live={<LiveStudentCourses />} />;
  }

  if (role === 'student' && section === 'Learning Space') {
    return (
      <DemoSwitch
        demo={<LearningContent role={role} section={section} />}
        live={<LiveStudentLearningSpace />}
      />
    );
  }

  // Timetable: the Head of HOSOM builds and publishes it; students and lecturers see their own.
  if (role === 'head-of-hosom' && section === 'Timetable') {
    return (
      <DemoSwitch
        demo={
          <EmptyState title="The timetable needs a signed-in account">
            Sign in as the Head of HOSOM to build and publish class and exam timetables.
          </EmptyState>
        }
        live={<TimetableBuilder />}
      />
    );
  }
  if ((role === 'student' || role === 'lecturer') && section === 'Timetable') {
    return (
      <DemoSwitch
        demo={
          role === 'student' ? (
            <LearningContent role={role} section={section} />
          ) : (
            <EmptyState title="Your timetable needs a signed-in account">Sign in to see the classes you teach.</EmptyState>
          )
        }
        live={<MyTimetable role={role} />}
      />
    );
  }

  if (role === 'student' && section === 'Academic Years') {
    return (
      <DemoSwitch
        demo={
          <EmptyState title="Academic years need a signed-in account">
            Sign in to see your current academic year and every previous one.
          </EmptyState>
        }
        live={<StudentAcademicYears />}
      />
    );
  }

  if (role === 'student' && section === 'Assessments') {
    return <DemoSwitch demo={<StudentAssessments />} live={<LiveStudentAssessments />} />;
  }

  if (role === 'student' && section === 'Fees') {
    return <StudentFinance />;
  }

  if (role === 'student' && section === 'Results') {
    return <DemoSwitch demo={<StudentResults />} live={<MyGrades />} />;
  }

  // Lecturer workspace.
  if (role === 'lecturer' && section === 'My Courses') {
    return <DemoSwitch demo={<LecturerCourses />} live={<LiveLecturerCourses />} />;
  }

  if (role === 'lecturer' && section === 'Materials') {
    return <DemoSwitch demo={<LecturerMaterials />} live={<LiveLecturerMaterials />} />;
  }

  // Media officers add and publish course materials with the same studio lecturers use.
  if (role === 'media' && (section === 'Course Materials' || section === 'Media Library')) {
    return (
      <DemoSwitch
        demo={<ManagementContent role={role} section={section} />}
        live={<LiveLecturerMaterials audience="media" heading={section} />}
      />
    );
  }

  if (role === 'lecturer' && section === 'Live Classes') {
    return <DemoSwitch demo={<LecturerLiveClasses />} live={<LiveLecturerLiveClasses />} />;
  }

  if (role === 'lecturer' && section === 'Enrolled Students') {
    return <DemoSwitch demo={<LecturerStudents />} live={<LiveLecturerStudents />} />;
  }

  if (role === 'lecturer' && section === 'My Lecturer Profile') {
    return <LecturerProfile />;
  }

  if (role === 'lecturer' && section === 'Assignments') {
    return <DemoSwitch demo={<LecturerAssignments />} live={<LiveLecturerAssignments />} />;
  }

  if (role === 'lecturer' && section === 'Quizzes & Exams') {
    return <DemoSwitch demo={<LecturerQuizzes />} live={<LiveLecturerAssessments />} />;
  }

  if (role === 'student' && section === 'Quizzes & Exams') {
    return (
      <DemoSwitch
        demo={<EmptyState title="Quizzes & exams">Sign in to sit the quizzes and exams your lecturers publish.</EmptyState>}
        live={<LiveStudentQuizzes />}
      />
    );
  }

  if (role === 'head-of-programs' && section === 'Exam Approval') {
    return <DemoSwitch demo={<WorkflowWorkspace role={role} section={section} />} live={<LiveAssessmentApprovals />} />;
  }

  if (role === 'lecturer' && section === 'Marks') {
    return <DemoSwitch demo={<LecturerMarking section={section} />} live={<LecturerGradebook />} />;
  }

  if (role === 'head-of-programs' && section === 'Grading') {
    return (
      <DemoSwitch
        demo={<EmptyState title="Grading needs a signed-in account">Sign in as the Head of Programs to create the year&apos;s grading scheme.</EmptyState>}
        live={<GradingSettings />}
      />
    );
  }

  if (
    role === 'lecturer' &&
    (section === 'Submissions' || section === 'Marks')
  ) {
    return (
      <DemoSwitch
        demo={<LecturerMarking section={section} />}
        live={<LiveLecturerMarking section={section} />}
      />
    );
  }

  if (role === 'lecturer' && section === 'Announcements') {
    return <LecturerAnnouncements />;
  }

  if (role === 'finance' && section === 'Announcements') {
    return <FinanceAnnouncementsWorkspace />;
  }

  if (role === 'finance' && section === 'Events') {
    notFound();
  }

  if (section === 'Announcements') {
    return <CommunicationsWorkspace role={role} section="Announcements" />;
  }

  if (section === 'Events') {
    return <CommunicationsWorkspace role={role} section="Events" />;
  }

  if (section === 'Notifications') {
    return <NotificationsWorkspace role={role} />;
  }

  if (section === 'Mailer' && ['lecturer', 'secretariat', 'finance', 'administration', 'head-of-programs', 'head-of-hosom', 'director', 'media', 'system-admin'].includes(role)) {
    return <DemoSwitch demo={role === 'lecturer' || role === 'secretariat' ? <AccountContent role={role} section={section} /> : <ManagementContent role={role} section={section} />} live={<ExternalMailer />} />;
  }

  if (section === 'Fees Collection' || section === 'Fee Accounts') {
    return <FeeAccountsWorkspace />;
  }

  if (supportsLearningContent(role, section)) {
    return <LearningContent role={role} section={section} />;
  }

  if (supportsAccountContent(role, section)) {
    return <AccountContent role={role} section={section} />;
  }

  // System Administration workspace.
  if (role === 'system-admin' && section === 'Users') {
    return <SystemAdminUsers />;
  }

  // Staff details and institutional mail are shared with Administration.
  if ((role === 'system-admin' || role === 'administration') && section === 'Staff Management') {
    return (
      <DemoSwitch demo={<ManagementContent role={role} section={section} />} live={<StaffManagementLive role={role} />} />
    );
  }

  if (role === 'system-admin') {
    const live: Record<string, ReactNode> = {
      'Academic Setup': <HopEnrolmentMonitoring title="Academic Setup" />,
      'Security & Sessions': <SecuritySessionsLive />,
      'Audit Trail': <AuditTrailLive />,
      Integrations: <IntegrationsLive />,
      Backups: <BackupsLive />,
      'System Settings': <SystemSettingsLive />,
      'System Reports': <SystemReportsLive />,
    };
    if (section in live) {
      return <DemoSwitch demo={<ManagementContent role={role} section={section} />} live={live[section]} />;
    }
  }

  if (role === 'system-admin' && section === 'Programmes') {
    return <ProgrammesManager />;
  }

  if (role === 'system-admin' && section === 'Courses') {
    return <CoursesManager />;
  }

  // Academic years: the Head of Programs runs them, the Head of HOSOM follows them (view only).
  if ((role === 'head-of-programs' || role === 'head-of-hosom') && section === 'Academic Years') {
    return (
      <DemoSwitch
        demo={
          <EmptyState title="Academic years need a signed-in account">
            Sign in as the Head of Programs to create academic years, place their classes and let them start on time.
          </EmptyState>
        }
        live={<AcademicYearsWorkspace basePath={`/portal/${role}/academic-years`} />}
      />
    );
  }

  // Head of Programs workspace.
  if (role === 'head-of-programs' && section === 'Programmes') {
    return <HopProgrammesManager />;
  }

  if (role === 'head-of-programs' && section === 'Courses') {
    return <HopCoursesManager />;
  }

  if (role === 'head-of-programs' && section === 'Lecturers') {
    return (
      <DemoSwitch
        demo={<ManagementContent role={role} section={section} />}
        live={<HopLecturersWorkspace />}
      />
    );
  }

  if (role === 'head-of-programs' && section === 'Enrolment Monitoring') {
    return (
      <DemoSwitch
        demo={<ManagementContent role={role} section={section} />}
        live={<HopEnrolmentMonitoring />}
      />
    );
  }

  if (role === 'head-of-programs' && section === 'Intake Management') {
    return <IntakeManagementWorkspace />;
  }

  // Admissions workflows.
  if (
    (role === 'secretariat' &&
      ['Applications', 'Admissions', 'Enrolment'].includes(section)) ||
    (role === 'head-of-programs' && section === 'Admission Approvals')
  ) {
    return <AdmissionsWorkspace role={role} section={section} />;
  }

  // Finance Fee Accounts workspace.
  if (role === 'finance' && section === 'Fee Accounts') {
    return <FeeAccountsWorkspace />;
  }

  if (role === 'finance' && section === 'Receipts') {
    return <ReceiptsWorkspace />;
  }

  if (role === 'finance' && section === 'Payments') {
    return <PaymentsWorkspace />;
  }

  if (role === 'finance' && section === 'Balances') {
    return <BalancesWorkspace />;
  }

  if (role === 'finance' && section === 'Documents') {
    return <DocumentsWorkspace />;
  }

  if (role === 'finance' && section === 'Reports') {
    return <ReportsWorkspace />;
  }

  if (role === 'secretariat' && section === 'Documents') {
    return <ArchiveWorkspace />;
  }

  if (role === 'secretariat' && section === 'Reports') {
    return <SecretariatReports />;
  }

  if (role === 'administration' && section === 'Reports') {
    return <AdministrationReports />;
  }

  if (
    ['secretariat', 'finance', 'administration', 'director', 'system-admin'].includes(role) &&
    ['Requisition', 'Requisitions'].includes(section)
  ) {
    return <RequisitionWorkspace role={role} />;
  }

  // Other management sections.
  if (supportsManagementContent(role, section)) {
    return <ManagementContent role={role} section={section} />;
  }

  // Other workflow sections.
  if (supportsWorkflow(role, section)) {
    return <WorkflowWorkspace role={role} section={section} />;
  }

  // Unknown or unsupported section.
  notFound();
}
