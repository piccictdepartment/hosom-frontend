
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
  if (role === 'student' && section === 'My Courses') {
    return <StudentCourses />;
  }

  if (role === 'student' && section === 'Assessments') {
    return <StudentAssessments />;
  }

  if (role === 'student' && section === 'Fees') {
    return <StudentFinance />;
  }

  if (role === 'student' && section === 'Results') {
    return <StudentResults />;
  }

  // Lecturer workspace.
  if (role === 'lecturer' && section === 'My Courses') {
    return <LecturerCourses />;
  }

  if (role === 'lecturer' && section === 'Materials') {
    return <LecturerMaterials />;
  }

  if (role === 'lecturer' && section === 'Live Classes') {
    return <LecturerLiveClasses />;
  }

  if (role === 'lecturer' && section === 'Enrolled Students') {
    return <LecturerStudents />;
  }

  if (role === 'lecturer' && section === 'My Lecturer Profile') {
    return <LecturerProfile />;
  }

  if (role === 'lecturer' && section === 'Assignments') {
    return <LecturerAssignments />;
  }

  if (role === 'lecturer' && section === 'Quizzes & Exams') {
    return <LecturerQuizzes />;
  }

  if (
    role === 'lecturer' &&
    (section === 'Submissions' || section === 'Marks')
  ) {
    return <LecturerMarking section={section} />;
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

  if (role === 'system-admin' && section === 'Programmes') {
    return <ProgrammesManager />;
  }

  if (role === 'system-admin' && section === 'Courses') {
    return <CoursesManager />;
  }

  // Head of Programs workspace.
  if (role === 'head-of-programs' && section === 'Programmes') {
    return <HopProgrammesManager />;
  }

  if (role === 'head-of-programs' && section === 'Courses') {
    return <HopCoursesManager />;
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
