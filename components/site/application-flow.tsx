
'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  admissionsApi,
  type AdmissionApplication,
  type AdmissionIntake,
  type IntakeProgram,
} from '@/lib/admissions-api';

type Application = {
  intakeProgramId: string;
  firstName: string;
  lastName: string;
  gender: string;
  age: string;
  maritalStatus: string;
  phone: string;
  email: string;
  qualification: string;
  residentialAddress: string;
  permanentAddress: string;
  village: string;
  traditionalAuthority: string;
  district: string;
  country: string;
  piccStatus: string;
  serviceGroup: string;
  denomination: string;
  learningMode: string;
};

const initialApplication: Application = {
  intakeProgramId: '',
  firstName: '',
  lastName: '',
  gender: '',
  age: '',
  maritalStatus: '',
  phone: '',
  email: '',
  qualification: '',
  residentialAddress: '',
  permanentAddress: '',
  village: '',
  traditionalAuthority: '',
  district: '',
  country: 'Malawi',
  piccStatus: '',
  serviceGroup: '',
  denomination: '',
  learningMode: '',
};

const labels = [
  'Programme',
  'Personal details',
  'Address & church',
  'Review',
];

function formatDate(value?: string | null) {
  if (!value) return 'Not specified';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Not specified';

  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;

  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return 'Something went wrong while processing your application. Please try again.';
}

function unwrapApplication(
  response: AdmissionApplication | { data: AdmissionApplication },
): AdmissionApplication {
  if (
    response &&
    typeof response === 'object' &&
    'data' in response
  ) {
    return response.data;
  }

  return response as AdmissionApplication;
}

function unwrapIntakes(
  response:
    | AdmissionIntake[]
    | { data: AdmissionIntake[] },
): AdmissionIntake[] {
  if (Array.isArray(response)) return response;

  if (
    response &&
    typeof response === 'object' &&
    'data' in response &&
    Array.isArray(response.data)
  ) {
    return response.data;
  }

  return [];
}

export function ApplicationFlow() {
  const [step, setStep] = useState(1);

  const [application, setApplication] =
    useState<Application>(initialApplication);

  const [intakes, setIntakes] = useState<AdmissionIntake[]>([]);
  const [loadingIntakes, setLoadingIntakes] = useState(true);
  const [intakeError, setIntakeError] = useState('');

  const [nationalIdName, setNationalIdName] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState('');
  const [submittedApplication, setSubmittedApplication] =
    useState<AdmissionApplication | null>(null);

  // --------------------------------------------------
  // LOAD PUBLISHED INTAKES AND OPEN PROGRAMMES
  // --------------------------------------------------

  useEffect(() => {
    let active = true;

    async function loadIntakes() {
      setLoadingIntakes(true);
      setIntakeError('');

      try {
        const response = await admissionsApi.listPublicIntakes();
        const availableIntakes = unwrapIntakes(response);

        if (!active) return;

        const openIntakes = availableIntakes
          .map((intake) => ({
            ...intake,
            programs: (intake.programs ?? []).filter(
              (program) => program.isOpen,
            ),
          }))
          .filter((intake) => intake.programs && intake.programs.length > 0);

        setIntakes(openIntakes);

        if (openIntakes.length > 0) {
          const firstIntake = openIntakes[0];
          const firstProgram = firstIntake.programs?.[0];

          setApplication((previous) => ({
            ...previous,
            intakeProgramId: firstProgram?.id ?? '',
          }));
        }
      } catch (error) {
        if (!active) return;

        setIntakeError(getErrorMessage(error));
      } finally {
        if (active) {
          setLoadingIntakes(false);
        }
      }
    }

    loadIntakes();

    return () => {
      active = false;
    };
  }, []);

  // --------------------------------------------------
  // SELECTED INTAKE AND PROGRAMME
  // --------------------------------------------------

  const availablePrograms = useMemo(() => {
    return intakes.flatMap((intake) =>
      (intake.programs ?? []).map((program) => ({
        ...program,
        intakeName: intake.name,
        intakeId: intake.id,
      })),
    );
  }, [intakes]);

  const selectedProgram = availablePrograms.find(
    (program) => program.id === application.intakeProgramId,
  );

  const selectedIntake = intakes.find(
    (intake) => intake.id === selectedProgram?.intakeId,
  );

  const programsForSelectedIntake: IntakeProgram[] =
    selectedIntake?.programs ?? [];

  // --------------------------------------------------
  // FORM FIELD UPDATES
  // --------------------------------------------------

  function update<K extends keyof Application>(
    key: K,
    value: Application[K],
  ) {
    setApplication((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function handleIntakeChange(intakeId: string) {
    const intake = intakes.find((item) => item.id === intakeId);
    const firstProgram = intake?.programs?.[0];

    update('intakeProgramId', firstProgram?.id ?? '');
  }

  // --------------------------------------------------
  // SUBMIT APPLICATION
  // --------------------------------------------------

  async function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmissionError('');

    if (step < 4) {
      setStep((previous) => previous + 1);
      return;
    }

    if (!confirmed || submitting) return;

    if (!application.intakeProgramId) {
      setSubmissionError(
        'Please select an available intake and programme before submitting.',
      );
      setStep(1);
      return;
    }

    setSubmitting(true);

    try {
      const response = await admissionsApi.submitApplication({
        intakeProgramId: application.intakeProgramId,
        firstName: application.firstName.trim(),
        surname: application.lastName.trim(),
        gender: application.gender || null,
        age: application.age ? Number(application.age) : null,
        maritalStatus: application.maritalStatus || null,
        phone: application.phone.trim(),
        email: application.email.trim(),
        qualification: application.qualification || null,
        residentialAddress: application.residentialAddress.trim() || null,
        permanentAddress: application.permanentAddress.trim() || null,
        village: application.village.trim() || null,
        traditionalAuthority:
          application.traditionalAuthority.trim() || null,
        district: application.district.trim() || null,
        country: application.country.trim() || null,
        piccStatus: application.piccStatus || null,
        serviceGroup: application.serviceGroup.trim() || null,
        denomination: application.denomination.trim() || null,
        learningMode: application.learningMode || null,
      });

      const result = unwrapApplication(response);

      if (!result || !result.id || !result.reference) {
        throw new Error(
          'The server response did not contain the application reference. Please check the Secretariat Applications workspace before submitting again.',
        );
      }

      setSubmittedApplication(result);
    } catch (error) {
      setSubmissionError(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  // --------------------------------------------------
  // SUCCESS SCREEN
  // --------------------------------------------------

  if (submittedApplication) {
    return (
      <main className="application-page">
        <div className="application-wrap">
          <aside className="application-intro">
            <p className="eyebrow">Admissions</p>
            <h1>
              Begin your
              <br />
              <em>HOSOM journey.</em>
            </h1>
            <p>
              Your application has been submitted to the HOSOM admissions
              system.
            </p>
          </aside>

          <section
            className="application-card application-success"
            role="status"
            aria-live="polite"
          >
            <span className="success-icon" aria-hidden="true">
              ✓
            </span>

            <h2>Application submitted successfully</h2>

            <p>
              Thank you, {submittedApplication.firstName}{' '}
              {submittedApplication.surname}. Your application has been
              received by HOSOM. A confirmation email with your application
              reference has been sent to{' '}
              <strong>{submittedApplication.email}</strong>. If you cannot
              find it, please check your spam or junk folder.
            </p>

            <div className="application-review">
              <strong>Your application reference</strong>
              <span>{submittedApplication.reference}</span>

              <strong>Application status</strong>
              <span>{submittedApplication.status}</span>

              <strong>Applicant</strong>
              <span>
                {submittedApplication.firstName}{' '}
                {submittedApplication.surname}
              </span>

              <strong>Email</strong>
              <span>{submittedApplication.email}</span>

              <strong>Submission date</strong>
              <span>
                {formatDate(submittedApplication.submittedAt)}
              </span>
            </div>

            <p className="application-small">
              Keep your application reference safe. You will need it when
              making enquiries about your application.
              {nationalIdName
                ? ' Your selected identity document was not uploaded. Please follow the instructions provided by HOSOM for document submission.'
                : ''}
            </p>

            <div className="application-actions">
              <Link
                className="button"
                href="/"
              >
                Return home
              </Link>

              <Link
                className="outline-button"
                href="/admissions"
              >
                Admissions page
              </Link>
            </div>
          </section>
        </div>
      </main>
    );
  }

  // --------------------------------------------------
  // MAIN APPLICATION FORM
  // --------------------------------------------------

  return (
    <main className="application-page">
      <div className="application-wrap">
        <aside className="application-intro">
          <p className="eyebrow">Admissions</p>

          <h1>
            Begin your
            <br />
            <em>HOSOM journey.</em>
          </h1>

          <p>
            Complete the application form with your personal, academic
            and church information.
          </p>

          <div className="application-stepper" aria-label="Application steps">
            {labels.map((name, index) => (
              <span
                className={step >= index + 1 ? 'active' : ''}
                key={name}
              >
                <i>{index + 1}</i>
                {name}
              </span>
            ))}
          </div>

          <section className="application-dates">
            <p className="eyebrow">Important dates</p>

            {selectedIntake ? (
              <>
                <div>
                  <span>Selected intake</span>
                  <b>{selectedIntake.name}</b>
                </div>

                <div>
                  <span>Registration opens</span>
                  <b>
                    {formatDate(selectedIntake.applicationOpensAt)}
                  </b>
                </div>

                <div>
                  <span>Registration deadline</span>
                  <b>
                    {formatDate(selectedIntake.applicationClosesAt)}
                  </b>
                </div>
              </>
            ) : (
              <div>
                <span>Intake dates</span>
                <b>
                  {loadingIntakes
                    ? 'Loading...'
                    : 'No published intake available'}
                </b>
              </div>
            )}
          </section>

          <section className="registration-process">
            <h2>Registration process</h2>

            <p>
              Complete the steps below to begin your application journey.
            </p>

            <ol>
              <li>Choose an available intake and programme.</li>
              <li>Complete your personal and academic details.</li>
              <li>Provide your address and church information.</li>
              <li>Review and submit your application.</li>
            </ol>
          </section>
        </aside>

        <form className="application-card" onSubmit={advance}>
          {/* STEP 1: PROGRAMME AND INTAKE */}

          {step === 1 && (
            <>
              <p className="eyebrow">Step 1 of 4</p>
              <h2>Programme and intake</h2>

              {loadingIntakes && (
                <p>Loading available intakes and programmes...</p>
              )}

              {intakeError && (
                <div className="application-error" role="alert">
                  {intakeError}
                </div>
              )}

              {!loadingIntakes && !intakeError && intakes.length === 0 && (
                <div className="application-error" role="alert">
                  There are currently no published intakes with open
                  programmes available for applications. Please check
                  again later.
                </div>
              )}

              <label>
                Intake / cohort

                <select
                  value={selectedIntake?.id ?? ''}
                  onChange={(event) =>
                    handleIntakeChange(event.target.value)
                  }
                  required
                  disabled={loadingIntakes || intakes.length === 0}
                >
                  <option value="">Select an intake</option>

                  {intakes.map((intake) => (
                    <option key={intake.id} value={intake.id}>
                      {intake.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Programme

                <select
                  value={application.intakeProgramId}
                  onChange={(event) =>
                    update('intakeProgramId', event.target.value)
                  }
                  required
                  disabled={
                    loadingIntakes ||
                    programsForSelectedIntake.length === 0
                  }
                >
                  <option value="">Select a programme</option>

                  {programsForSelectedIntake.map((program) => (
                    <option key={program.id} value={program.id}>
                      {program.program.name}
                      {program.program.code
                        ? ` (${program.program.code})`
                        : ''}
                    </option>
                  ))}
                </select>
              </label>

              <button
                className="button application-full"
                type="submit"
                disabled={
                  loadingIntakes ||
                  !application.intakeProgramId ||
                  intakes.length === 0
                }
              >
                Continue →
              </button>
            </>
          )}

          {/* STEP 2: PERSONAL DETAILS */}

          {step === 2 && (
            <>
              <p className="eyebrow">Step 2 of 4</p>
              <h2>Personal details</h2>

              <div className="application-fields">
                <label>
                  First name *

                  <input
                    required
                    value={application.firstName}
                    onChange={(event) =>
                      update('firstName', event.target.value)
                    }
                    placeholder="First name"
                  />
                </label>

                <label>
                  Last name *

                  <input
                    required
                    value={application.lastName}
                    onChange={(event) =>
                      update('lastName', event.target.value)
                    }
                    placeholder="Last name"
                  />
                </label>
              </div>

              <div className="application-fields three">
                <label>
                  Gender *

                  <select
                    required
                    value={application.gender}
                    onChange={(event) =>
                      update('gender', event.target.value)
                    }
                  >
                    <option value="">Select</option>
                    <option>Female</option>
                    <option>Male</option>
                    <option>Prefer not to say</option>
                  </select>
                </label>

                <label>
                  Age *

                  <input
                    type="number"
                    min="16"
                    max="120"
                    required
                    value={application.age}
                    onChange={(event) =>
                      update('age', event.target.value)
                    }
                    placeholder="Age"
                  />
                </label>

                <label>
                  Marital status *

                  <select
                    required
                    value={application.maritalStatus}
                    onChange={(event) =>
                      update('maritalStatus', event.target.value)
                    }
                  >
                    <option value="">Select</option>
                    <option>Single</option>
                    <option>Married</option>
                    <option>Widowed</option>
                    <option>Divorced</option>
                  </select>
                </label>
              </div>

              <div className="application-fields">
                <label>
                  Phone / mobile *

                  <input
                    type="tel"
                    required
                    value={application.phone}
                    onChange={(event) =>
                      update('phone', event.target.value)
                    }
                    placeholder="+265 700 000 000"
                  />
                </label>

                <label>
                  Email *

                  <input
                    type="email"
                    required
                    value={application.email}
                    onChange={(event) =>
                      update('email', event.target.value)
                    }
                    placeholder="email@address.com"
                  />
                </label>
              </div>

              <label>
                Highest completed qualification

                <select
                  value={application.qualification}
                  onChange={(event) =>
                    update('qualification', event.target.value)
                  }
                >
                  <option value="">Select qualification</option>
                  <option>
                    Malawi School Certificate of Education
                  </option>
                  <option>Diploma</option>
                  <option>Undergraduate degree</option>
                  <option>Postgraduate degree</option>
                </select>
              </label>

              <div className="application-actions">
                <button
                  className="outline-button"
                  type="button"
                  onClick={() => setStep(1)}
                >
                  ← Back
                </button>

                <button className="button" type="submit">
                  Continue →
                </button>
              </div>
            </>
          )}

          {/* STEP 3: ADDRESS AND CHURCH DETAILS */}

          {step === 3 && (
            <>
              <p className="eyebrow">Step 3 of 4</p>
              <h2>Address and church details</h2>

              <p className="application-field-heading">
                Address information
              </p>

              <label>
                Residential address *

                <input
                  required
                  value={application.residentialAddress}
                  onChange={(event) =>
                    update('residentialAddress', event.target.value)
                  }
                  placeholder="Current neighbourhood / area"
                />
              </label>

              <label>
                Permanent home address *

                <input
                  required
                  value={application.permanentAddress}
                  onChange={(event) =>
                    update('permanentAddress', event.target.value)
                  }
                  placeholder="Home village address"
                />
              </label>

              <div className="application-fields">
                <label>
                  Village *

                  <input
                    required
                    value={application.village}
                    onChange={(event) =>
                      update('village', event.target.value)
                    }
                    placeholder="Village name"
                  />
                </label>

                <label>
                  T/A *

                  <input
                    required
                    value={application.traditionalAuthority}
                    onChange={(event) =>
                      update('traditionalAuthority', event.target.value)
                    }
                    placeholder="Traditional Authority"
                  />
                </label>
              </div>

              <div className="application-fields">
                <label>
                  District *

                  <input
                    required
                    value={application.district}
                    onChange={(event) =>
                      update('district', event.target.value)
                    }
                    placeholder="District"
                  />
                </label>

                <label>
                  Country *

                  <input
                    required
                    value={application.country}
                    onChange={(event) =>
                      update('country', event.target.value)
                    }
                  />
                </label>
              </div>

              <p className="application-field-heading">
                Church and learning
              </p>

              <div className="application-fields">
                <label>
                  PICC status *

                  <select
                    required
                    value={application.piccStatus}
                    onChange={(event) =>
                      update('piccStatus', event.target.value)
                    }
                  >
                    <option value="">Select status</option>
                    <option>Member</option>
                    <option>Regular attendee</option>
                    <option>New attendee</option>
                    <option>Not a PICC attendee</option>
                  </select>
                </label>

                <label>
                  PICC service group

                  <input
                    value={application.serviceGroup}
                    onChange={(event) =>
                      update('serviceGroup', event.target.value)
                    }
                    placeholder="e.g. Ushering, Choir"
                  />
                </label>
              </div>

              <label>
                Church denomination *

                <input
                  required
                  value={application.denomination}
                  onChange={(event) =>
                    update('denomination', event.target.value)
                  }
                  placeholder="Your church denomination"
                />
              </label>

              <label>
                Preferred mode of learning *

                <select
                  required
                  value={application.learningMode}
                  onChange={(event) =>
                    update('learningMode', event.target.value)
                  }
                >
                  <option value="">Select mode of learning</option>
                  <option>Online with scheduled sessions</option>
                  <option>Blended learning</option>
                  <option>In-person learning</option>
                </select>
              </label>

              <p className="application-field-heading">
                Identity document
              </p>

              <label>
                National ID document

                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(event) =>
                    setNationalIdName(
                      event.target.files?.[0]?.name ?? '',
                    )
                  }
                />

                <small>
                  {nationalIdName
                    ? `Selected: ${nationalIdName}`
                    : 'You may select a PDF, JPG or PNG file. Document uploading is not yet connected to the backend.'}
                </small>
              </label>

              <div className="application-actions">
                <button
                  className="outline-button"
                  type="button"
                  onClick={() => setStep(2)}
                >
                  ← Back
                </button>

                <button className="button" type="submit">
                  Continue →
                </button>
              </div>
            </>
          )}

          {/* STEP 4: REVIEW */}

          {step === 4 && (
            <>
              <p className="eyebrow">Step 4 of 4</p>
              <h2>Review your application</h2>

              <div className="application-review">
                <strong>
                  {selectedProgram?.program.name ?? 'Programme not selected'}
                </strong>

                <span>
                  {selectedIntake?.name ?? 'Intake not selected'}
                </span>

                <span>
                  Applicant: {application.firstName}{' '}
                  {application.lastName}
                </span>

                <span>Gender: {application.gender}</span>
                <span>Age: {application.age}</span>
                <span>Marital status: {application.maritalStatus}</span>
                <span>Phone: {application.phone}</span>
                <span>Email: {application.email}</span>

                <span>
                  Address: {application.residentialAddress},{' '}
                  {application.district}
                </span>

                <span>
                  Permanent address: {application.permanentAddress}
                </span>

                <span>
                  Village: {application.village}
                </span>

                <span>
                  Traditional Authority: {application.traditionalAuthority}
                </span>

                <span>
                  Country: {application.country}
                </span>

                <span>
                  Qualification: {application.qualification || 'Not provided'}
                </span>

                <span>
                  PICC status: {application.piccStatus}
                </span>

                <span>
                  Service group: {application.serviceGroup || 'Not provided'}
                </span>

                <span>
                  Church: {application.denomination}
                </span>

                <span>
                  Learning mode: {application.learningMode}
                </span>

                <span>
                  National ID file: {nationalIdName || 'Not selected'}
                </span>
              </div>

              <label className="application-confirm">
                <input
                  type="checkbox"
                  required
                  checked={confirmed}
                  onChange={(event) =>
                    setConfirmed(event.target.checked)
                  }
                />{' '}
                I confirm that the information provided is accurate
                and complete.
              </label>

              {submissionError && (
                <div className="application-error" role="alert">
                  {submissionError}
                </div>
              )}

              <div className="application-actions">
                <button
                  className="outline-button"
                  type="button"
                  disabled={submitting}
                  onClick={() => setStep(3)}
                >
                  ← Back
                </button>

                <button
                  className="button"
                  type="submit"
                  disabled={!confirmed || submitting}
                >
                  {submitting
                    ? 'Submitting application...'
                    : 'Submit application'}
                </button>
              </div>

              <p className="application-small">
                Your application will be submitted to the HOSOM
                admissions system for processing by the Secretariat.
                Selecting an identity document above does not upload it.
              </p>
            </>
          )}
        </form>
      </div>
    </main>
  );
}
