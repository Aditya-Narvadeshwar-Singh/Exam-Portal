import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { useAuth } from '../contexts/AuthContext'
import { assertRegistrationEligibility } from '../utils/examEligibility'

const steps = ['Basic Details', 'Documents', 'Review & Submit']

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function validatePhone(phone) {
  return /^[0-9]{10}$/.test(phone)
}

function normalizeEmail(email) {
  return (email || '').trim().toLowerCase()
}

function inferUnlockedFieldsFromReason(reasonText) {
  const reasonRaw = String(reasonText || '')
  const reason = reasonRaw.toLowerCase()
  const tokens = reasonRaw.match(/\[[^\]]+\]/g) || []
  const tokenMap = {
    '[Photo]': ['photo_path'],
    '[Signature]': ['signature_path'],
    '[10th Marksheet]': ['marksheet_10th_path', 'marksheet_10_url'],
    '[12th Marksheet]': ['marksheet_12th_path', 'marksheet_12_url']
  }
  const unlocked = new Set()
  tokens.forEach((t) => {
    const keys = tokenMap[t]
    if (keys) keys.forEach((k) => unlocked.add(k))
  })
  // Backward compatibility with old free-text rejection reasons.
  if (unlocked.size === 0) {
    if (reason.includes('photo')) unlocked.add('photo_path')
    if (reason.includes('signature')) unlocked.add('signature_path')
    if (reason.includes('10th marksheet')) unlocked.add('marksheet_10th_path')
    if (reason.includes('12th marksheet')) unlocked.add('marksheet_12th_path')
  }
  return unlocked
}

const VerifiedBadge = ({ locked }) => (
  <label className="inline-flex items-center gap-1 text-xs text-gray-600 select-none">
    <input type="checkbox" checked={locked} readOnly disabled className="h-3.5 w-3.5 rounded border-gray-300" />
    Verified by Admin
  </label>
)

const ExamRegistrationWizard = () => {
  const { examId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isRectifying = searchParams.get('rectify') === '1'

  const [currentStep, setCurrentStep] = useState(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [rectifyMode, setRectifyMode] = useState(false)
  const [rectifyUnlockedFields, setRectifyUnlockedFields] = useState(new Set())

  const [application, setApplication] = useState(null)
  const [declarationAccepted, setDeclarationAccepted] = useState(false)

  const [step1, setStep1] = useState({
    name: '',
    email: '',
    phone: ''
  })

  const [isOtpSent, setIsOtpSent] = useState(false)
  const [otpVerifiedEmail, setOtpVerifiedEmail] = useState(null)
  const [otpCode, setOtpCode] = useState('')
  const [otpSending, setOtpSending] = useState(false)
  const [otpVerifying, setOtpVerifying] = useState(false)

  const [step2, setStep2] = useState({
    photo: null,
    signature: null
  })

  const progress = useMemo(() => (currentStep / steps.length) * 100, [currentStep])

  const curEmailNorm = useMemo(() => normalizeEmail(step1.email), [step1.email])
  const appEmailNorm = useMemo(() => normalizeEmail(application?.email), [application?.email])

  const isVerified = useMemo(() => {
    if (!curEmailNorm) return false
    if (application && appEmailNorm && appEmailNorm === curEmailNorm) return true
    if (otpVerifiedEmail && otpVerifiedEmail === curEmailNorm) return true
    return false
  }, [application, appEmailNorm, curEmailNorm, otpVerifiedEmail])

  const { data: exam, isLoading: examLoading, error: examError } = useQuery({
    queryKey: ['exam', examId],
    queryFn: async () => {
      const res = await axios.get(`/api/exams/${examId}`)
      return res.data
    },
    enabled: !!examId
  })

  const { data: precheck } = useQuery({
    queryKey: ['eligibility-precheck', examId],
    queryFn: async () => (await axios.get(`/api/exam-applications/eligibility-precheck/${examId}`)).data,
    enabled: !!examId
  })

  const eligibilityProfile = useMemo(
    () => ({
      dob: application?.dob,
      marks_10th: application?.marks_10th,
      marks_12th: application?.marks_12th
    }),
    [application]
  )

  const eligibilityResult = useMemo(() => {
    if (!exam) return null
    return assertRegistrationEligibility(exam, eligibilityProfile)
  }, [exam, eligibilityProfile])

  useEffect(() => {
    if (otpVerifiedEmail && otpVerifiedEmail !== curEmailNorm) {
      setOtpVerifiedEmail(null)
      setIsOtpSent(false)
      setOtpCode('')
    }
  }, [curEmailNorm, otpVerifiedEmail])

  useEffect(() => {
    // Require fresh consent each time user reaches review step
    if (currentStep !== 3) setDeclarationAccepted(false)
  }, [currentStep])

  useEffect(() => {
    let isMounted = true
    const load = async () => {
      try {
        setLoading(true)
        setError('')

        const shouldRectify = isRectifying
        setRectifyMode(shouldRectify)
        if (shouldRectify) {
          try {
            await axios.post(`/api/exam-applications/rectify-init/${examId}`)
          } catch (rectifyError) {
            if (rectifyError?.response?.status !== 400 && rectifyError?.response?.status !== 404) {
              throw rectifyError
            }
          }
        }

        // Try to load existing in-progress application
        const res = await axios.get(`/api/exam-applications/current/${examId}`)
        if (!isMounted) return

        const app = res.data
        setApplication(app)
        const unlocked = shouldRectify
          ? inferUnlockedFieldsFromReason(app?.registration?.rejection_reason || '')
          : new Set()
        setRectifyUnlockedFields(unlocked)
        setCurrentStep(app.current_step || 1)
        setStep1({
          name: app.name || user?.name || '',
          email: app.email || user?.email || '',
          phone: app.phone || ''
        })
      } catch (err) {
        // If 404, this just means no existing application; initialise with user data
        if (err.response && err.response.status === 404) {
          setApplication(null)
          setStep1(prev => ({
            ...prev,
            name: user?.name || '',
            email: user?.email || ''
          }))
          setCurrentStep(1)
        } else {
          setError(err.response?.data?.error || 'Failed to load application')
        }
      } finally {
        if (isMounted) setLoading(false)
      }
    }
    load()
    return () => {
      isMounted = false
    }
  }, [examId, user, isRectifying])

  const handleStep1Next = async () => {
    setError('')
    setSuccess('')
    if (!step1.name.trim() || !step1.email.trim() || !step1.phone.trim()) {
      setError('All fields are mandatory in this step.')
      return
    }
    if (!validateEmail(step1.email)) {
      setError('Please enter a valid email address.')
      return
    }
    if (!validatePhone(step1.phone)) {
      setError('Phone must be a 10-digit number.')
      return
    }
    if (!isVerified) {
      setError('Please verify your email with OTP before continuing.')
      return
    }
    try {
      setSaving(true)
      const payload = {
        name: step1.name.trim(),
        email: step1.email.trim(),
        phone: step1.phone.trim()
      }
      const res =
        isRectifying && application?.id
          ? await axios.put(`/api/exam-applications/${application.id}/step1`, payload)
          : await axios.post(`/api/exam-applications/start/${examId}`, {
              ...payload,
              is_rectification: isRectifying
            })
      setApplication(res.data)
      setCurrentStep(2)
      setSuccess('Step 1 saved successfully.')
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save step 1')
    } finally {
      setSaving(false)
    }
  }

  const isFieldEditable = (fieldKey) => {
    if (!rectifyMode) return true
    return rectifyUnlockedFields.has(fieldKey)
  }

  const isFieldLocked = (fieldKey) => !isFieldEditable(fieldKey)

  const handleSendOtp = async () => {
    setError('')
    setSuccess('')
    const email = step1.email.trim()
    if (!validateEmail(email)) {
      setError('Please enter a valid email address before requesting OTP.')
      return
    }
    try {
      setOtpSending(true)
      await axios.post('/api/auth/send-otp', { email })
      setIsOtpSent(true)
      setSuccess('OTP sent to your email.')
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to send OTP')
    } finally {
      setOtpSending(false)
    }
  }

  const handleVerifyOtp = async () => {
    setError('')
    setSuccess('')
    const email = normalizeEmail(step1.email)
    const code = otpCode.replace(/\D/g, '')
    if (!email) {
      setError('Please enter your email.')
      return
    }
    if (code.length !== 6) {
      setError('Please enter the 6-digit code.')
      return
    }
    try {
      setOtpVerifying(true)
      await axios.post('/api/auth/verify-otp', { email, otp: code })
      setOtpVerifiedEmail(email)
      setIsOtpSent(false)
      setOtpCode('')
      setSuccess('Email verified successfully.')
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid OTP')
    } finally {
      setOtpVerifying(false)
    }
  }

  const handleStep2Next = async () => {
    setError('')
    setSuccess('')
    if (!step2.photo && !application?.photo_path) {
      setError('Please upload a passport photo.')
      return
    }
    if (!step2.signature && !application?.signature_path) {
      setError('Please upload a signature image.')
      return
    }
    if (!application) {
      setError('Application not initialised. Please complete previous steps first.')
      return
    }
    try {
      setSaving(true)
      const formData = new FormData()
      if (step2.photo) formData.append('photo', step2.photo)
      if (step2.signature) formData.append('signature', step2.signature)

      const res = await axios.put(`/api/exam-applications/${application.id}/documents`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      setApplication(res.data)
      setCurrentStep(3)
      setSuccess('Documents uploaded successfully.')
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to upload documents')
    } finally {
      setSaving(false)
    }
  }

  const handleFinalSubmit = async () => {
    setError('')
    setSuccess('')
    if (!application) {
      setError('Application not initialised.')
      return
    }
    try {
      setSaving(true)
      const res = await axios.post(`/api/exam-applications/${application.id}/submit`)
      setApplication({
        ...res.data.application,
        registration: res.data.registration,
        portal_application_id: res.data.registration?.application_id
      })
      setSuccess('Application submitted successfully.')
      setSubmitted(true)
    } catch (err) {
      const data = err.response?.data
      if (data?.reasons?.length) {
        setError(Array.isArray(data.reasons) ? data.reasons.join(' ') : data.error)
      } else {
        setError(data?.error || 'Failed to submit application')
      }
    } finally {
      setSaving(false)
    }
  }

  const renderStep = () => {
    if (currentStep === 1) {
      return (
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Full Name</label>
              {rectifyMode ? <VerifiedBadge locked={isFieldLocked('name')} /> : null}
            <input
              type="text"
              value={step1.name}
              onChange={e => setStep1({ ...step1, name: e.target.value })}
                disabled={isFieldLocked('name')}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Email
                {isVerified && (
                  <span className="ml-2 text-green-600 font-normal" title="Email verified">
                    ✅
                  </span>
                )}
              </label>
              {rectifyMode ? <VerifiedBadge locked={isFieldLocked('email')} /> : null}
              <div className="mt-1 flex flex-col sm:flex-row gap-2 sm:items-stretch">
                <input
                  type="email"
                  value={step1.email}
                  onChange={e => setStep1({ ...step1, email: e.target.value })}
                  disabled={isFieldLocked('email')}
                  className="block w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                />
                {!isVerified && (
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={isFieldLocked('email') || otpSending || !validateEmail(step1.email.trim())}
                    className="shrink-0 rounded-lg border border-indigo-200 bg-white px-4 py-2 text-sm font-medium text-indigo-700 shadow-sm hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {otpSending ? 'Sending…' : 'Verify'}
                  </button>
                )}
              </div>
              {!isVerified && validateEmail(step1.email.trim()) && (
                <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50/80 p-3 space-y-2">
                  <p className="text-xs text-gray-600">
                    Click <span className="font-medium text-gray-800">Verify</span> to receive a 6-digit code by
                    email, then enter it below.
                  </p>
                  {isOtpSent && (
                    <p className="text-xs font-medium text-green-700">Code sent — check your inbox (and spam).</p>
                  )}
                  <label htmlFor="email-verification-code" className="block text-xs font-medium text-gray-700">
                    Verification code
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2 sm:items-stretch">
                    <input
                      id="email-verification-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={otpCode}
                      onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit code"
                      className="block w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-center text-lg tracking-[0.35em] font-mono shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyOtp}
                      disabled={otpVerifying || otpCode.replace(/\D/g, '').length !== 6}
                      className="shrink-0 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {otpVerifying ? 'Checking…' : 'Submit OTP'}
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Phone</label>
              {rectifyMode ? <VerifiedBadge locked={isFieldLocked('phone')} /> : null}
              <input
                type="tel"
                value={step1.phone}
                onChange={e => setStep1({ ...step1, phone: e.target.value })}
                disabled={isFieldLocked('phone')}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
                placeholder="10-digit mobile number"
              />
            </div>
          </div>
          {application && (
            <p className="text-sm text-gray-600">
              Application Number: <span className="font-semibold">{application.application_number}</span>
            </p>
          )}
        </div>
      )
    }

    if (currentStep === 2) {
      return (
        <div className="space-y-4">
          <div className="rounded-md border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm text-indigo-900">
            Upload all required documents for this exam application.
          </div>
          <div className="rounded-md border border-gray-200 bg-gray-50 px-4 py-2 text-xs text-gray-700">
            10th and 12th marksheets are fetched from your OTR (Candidate Profile). Update them from Complete Profile if needed.
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Latest Passport Photo</label>
            {rectifyMode ? <VerifiedBadge locked={isFieldLocked('photo_path')} /> : null}
            <input
              type="file"
              accept="image/*"
              onChange={e =>
                setStep2(prev => ({
                  ...prev,
                  photo: e.target.files && e.target.files[0] ? e.target.files[0] : null
                }))
              }
              disabled={isFieldLocked('photo_path')}
              className="mt-1 block w-full text-sm text-gray-900 border border-gray-300 rounded-md cursor-pointer focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
            <p className="mt-1 text-xs text-gray-500">Max size 2MB. JPG/PNG recommended.</p>
            {application?.photo_path && (
              <p className="mt-1 text-xs text-green-700">Existing photo uploaded.</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Signature</label>
            {rectifyMode ? <VerifiedBadge locked={isFieldLocked('signature_path')} /> : null}
            <input
              type="file"
              accept="image/*"
              onChange={e =>
                setStep2(prev => ({
                  ...prev,
                  signature: e.target.files && e.target.files[0] ? e.target.files[0] : null
                }))
              }
              disabled={isFieldLocked('signature_path')}
              className="mt-1 block w-full text-sm text-gray-900 border border-gray-300 rounded-md cursor-pointer focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
            <p className="mt-1 text-xs text-gray-500">Max size 2MB. JPG/PNG recommended.</p>
            {application?.signature_path && (
              <p className="mt-1 text-xs text-green-700">Existing signature uploaded.</p>
            )}
          </div>
        </div>
      )
    }

    const dob = application?.dob ? new Date(application.dob).toLocaleDateString('en-GB') : '—'
    const mobile = step1.phone ? `+91 ${step1.phone}` : '—'
    const photoUrl = application?.photo_path ? `/${application.photo_path.replace(/\\/g, '/')}` : ''
    const signUrl = application?.signature_path ? `/${application.signature_path.replace(/\\/g, '/')}` : ''

    return (
      <div className="space-y-4">
        <div className="border border-gray-300 rounded-md overflow-hidden bg-white">
          {/* Top progress strip */}
          <div className="h-2 bg-indigo-600" />

          {/* Header */}
          <div className="px-4 py-3 border-b border-gray-300">
            <div className="text-xs font-semibold text-gray-800">
              FINAL REVIEW: <span className="font-normal">Please verify all details. After submission, changes may not be allowed.</span>
            </div>
          </div>

          {/* Application number */}
          <div className="border-b border-gray-300">
            <div className="px-4 py-3">
              <div className="text-sm font-semibold text-gray-900">
                Application No.: <span className="font-bold text-gray-600">[Pending Submission]</span>
              </div>
            </div>
          </div>

          {/* Sections */}
          <div className="divide-y divide-gray-300 text-sm">
            <div className="bg-gray-100 px-4 py-2 font-semibold text-gray-900">SECTION 1: Personal Details</div>
            <div className="grid grid-cols-1 md:grid-cols-3">
              <div className="px-4 py-2 border-b md:border-b-0 md:border-r border-gray-300">
                <div className="text-xs text-gray-600">Candidate&apos;s Name</div>
                <div className="font-medium text-gray-900">{step1.name || '—'}</div>
              </div>
              <div className="px-4 py-2 border-b md:border-b-0 md:border-r border-gray-300">
                <div className="text-xs text-gray-600">Gender</div>
                <div className="font-medium text-gray-900">{application?.gender || '—'}</div>
              </div>
              <div className="px-4 py-2">
                <div className="text-xs text-gray-600">Category</div>
                <div className="font-medium text-gray-900">{application?.category || '—'}</div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 border-t border-gray-300">
              <div className="px-4 py-2 border-b md:border-b-0 md:border-r border-gray-300">
                <div className="text-xs text-gray-600">Date of Birth</div>
                <div className="font-medium text-gray-900">{dob}</div>
                {rectifyMode ? <VerifiedBadge locked={isFieldLocked('dob')} /> : null}
              </div>
              <div className="px-4 py-2 border-b md:border-b-0 md:border-r border-gray-300">
                <div className="text-xs text-gray-600">Nationality</div>
                <div className="font-medium text-gray-900">Indian</div>
              </div>
              <div className="px-4 py-2">
                <div className="text-xs text-gray-600">Application Status</div>
                <div className="font-medium text-gray-900">{application?.is_submitted ? 'Submitted' : 'In Review'}</div>
              </div>
            </div>

            <div className="bg-gray-100 px-4 py-2 font-semibold text-gray-900">SECTION 2: Contact Details</div>
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="px-4 py-2 border-b md:border-b-0 md:border-r border-gray-300">
                <div className="text-xs text-gray-600">Email Address</div>
                <div className="font-medium text-gray-900 break-all">{step1.email || '—'}</div>
              </div>
              <div className="px-4 py-2">
                <div className="text-xs text-gray-600">Mobile Number</div>
                <div className="font-medium text-gray-900">{mobile}</div>
              </div>
            </div>

            <div className="bg-gray-100 px-4 py-2 font-semibold text-gray-900">SECTION 3: Academic Details</div>
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="px-4 py-2 border-b md:border-b-0 md:border-r border-gray-300">
                <div className="text-xs text-gray-600">10th Roll Number</div>
                <div className="font-medium text-gray-900">{application?.roll_10th || '—'}</div>
                {rectifyMode ? <VerifiedBadge locked={isFieldLocked('roll_10th')} /> : null}
              </div>
              <div className="px-4 py-2">
                <div className="text-xs text-gray-600">12th Roll Number</div>
                <div className="font-medium text-gray-900">{application?.roll_12th || '—'}</div>
                {rectifyMode ? <VerifiedBadge locked={isFieldLocked('roll_12th')} /> : null}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 border-t border-gray-300">
              <div className="px-4 py-2 border-b md:border-b-0 md:border-r border-gray-300">
                <div className="text-xs text-gray-600">10th Standard Percentage</div>
                <div className="font-medium text-gray-900">{application?.marks_10th || '—'}</div>
                {rectifyMode ? <VerifiedBadge locked={isFieldLocked('marks_10th')} /> : null}
              </div>
              <div className="px-4 py-2">
                <div className="text-xs text-gray-600">12th Standard Percentage</div>
                <div className="font-medium text-gray-900">{application?.marks_12th || '—'}</div>
                {rectifyMode ? <VerifiedBadge locked={isFieldLocked('marks_12th')} /> : null}
              </div>
            </div>

            <div className="bg-gray-100 px-4 py-2 font-semibold text-gray-900">SECTION 4: Documents</div>
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="px-4 py-3 border-b md:border-b-0 md:border-r border-gray-300">
                <div className="text-xs font-semibold text-gray-800 mb-2">PHOTOGRAPH</div>
                <div className="border border-gray-300 bg-white h-32 flex items-center justify-center overflow-hidden">
                  {photoUrl ? (
                    <img src={photoUrl} alt="Passport photo" className="h-full object-contain" />
                  ) : (
                    <div className="text-xs text-gray-500">No photo uploaded</div>
                  )}
                </div>
                <div className="mt-2 text-xs text-gray-700 flex items-center justify-between">
                  <span>{application?.photo_path ? `[${application.photo_path.split(/[\\/]/).pop()}]` : ''}</span>
                  <span className={`font-semibold ${application?.photo_path ? 'text-green-700' : 'text-gray-500'}`}>
                    {application?.photo_path ? 'Upload Verified' : 'Not Uploaded'}
                  </span>
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-xs font-semibold text-gray-800 mb-2">SIGNATURE</div>
                <div className="border border-gray-300 bg-white h-32 flex items-center justify-center overflow-hidden">
                  {signUrl ? (
                    <img src={signUrl} alt="Signature" className="h-full object-contain" />
                  ) : (
                    <div className="text-xs text-gray-500">No signature uploaded</div>
                  )}
                </div>
                <div className="mt-2 text-xs text-gray-700 flex items-center justify-between">
                  <span>{application?.signature_path ? `[${application.signature_path.split(/[\\/]/).pop()}]` : ''}</span>
                  <span className={`font-semibold ${application?.signature_path ? 'text-green-700' : 'text-gray-500'}`}>
                    {application?.signature_path ? 'Upload Verified' : 'Not Uploaded'}
                  </span>
                </div>
              </div>
            </div>
            <div className="bg-gray-100 px-4 py-2 font-semibold text-gray-900">SECTION 4: Declaration & Submission</div>
            <div className="px-4 py-3 text-xs text-gray-700 leading-relaxed">
              I hereby declare that all the particulars given by me in this application form are true to the best of my
              knowledge and belief. I understand that if any information is found incorrect at any stage, my application
              may be cancelled. I agree to abide by the terms and conditions of the examination.
            </div>
          </div>
        </div>

        {examLoading && (
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
            Loading exam eligibility rules…
          </div>
        )}
        {examError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            Could not load exam details. Refresh the page or try again later.
          </div>
        )}
        {!examLoading && !examError && exam && eligibilityResult?.ok && (
          <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
            Eligible to Apply
          </div>
        )}
        {!examLoading && !examError && exam && eligibilityResult && !eligibilityResult.ok && (
          <div
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 space-y-1"
            role="alert"
          >
            {eligibilityResult.reasons.map((r, i) => (
              <p key={i}>
                {r}
              </p>
            ))}
          </div>
        )}

        <div className="flex items-start gap-3 border border-gray-200 bg-gray-50 rounded-md px-4 py-3">
          <input
            id="declarationAccepted"
            type="checkbox"
            checked={declarationAccepted}
            onChange={e => setDeclarationAccepted(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
          />
          <label htmlFor="declarationAccepted" className="text-xs text-gray-700 leading-relaxed">
            I confirm that I have read the declaration and the details filled by me are correct. I understand that after
            final submission, changes may not be allowed.
          </label>
        </div>

        <div className="flex items-center justify-center">
          <button
            type="button"
            disabled={
              saving ||
              !declarationAccepted ||
              examLoading ||
              !!examError ||
              !eligibilityResult?.ok
            }
            onClick={handleFinalSubmit}
            className="px-6 py-2 rounded-md bg-indigo-700 text-white text-sm font-semibold hover:bg-indigo-800 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {saving ? 'Submitting...' : 'CONFIRM & FINAL SUBMIT'}
          </button>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-600">Loading registration form...</div>
      </div>
    )
  }

  if (submitted) {
    const portalId = application?.registration?.application_id || application?.portal_application_id
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="max-w-xl w-full bg-white shadow rounded-lg p-6 space-y-4">
          <h2 className="text-2xl font-semibold text-gray-900">Application Submitted</h2>
          <p className="text-gray-700">Your application has been submitted successfully.</p>
          <div className="rounded-md border border-green-200 bg-green-50 p-4">
            <p className="text-sm text-gray-700">Application ID</p>
            <p className="text-xl font-bold text-green-800">{portalId || 'Will be assigned shortly'}</p>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await axios.get(`/api/applications/${application.id}/download`, {
                    responseType: 'blob'
                  })
                  const blob = new Blob([res.data], { type: 'application/pdf' })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = `${portalId || 'Application'}-Application-Form.pdf`
                  document.body.appendChild(a)
                  a.click()
                  a.remove()
                  URL.revokeObjectURL(url)
                } catch (e) {
                  setError(e.response?.data?.error || 'Failed to download application form')
                }
              }}
              className="px-4 py-2 rounded-md bg-indigo-600 text-white hover:bg-indigo-700"
            >
              Download Application Form
            </button>
            <button
              type="button"
              onClick={() => navigate('/student')}
              className="px-4 py-2 rounded-md border border-gray-300 text-gray-700 bg-white hover:bg-gray-50"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (precheck && !precheck.profileKnown) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="max-w-xl w-full bg-white shadow rounded-lg p-6 space-y-4">
          <h2 className="text-xl font-semibold text-gray-900">Complete Candidate Profile First</h2>
          <p className="text-sm text-gray-700">Your one-time profile is required before you can apply for exams.</p>
          <button onClick={() => navigate('/complete-profile')} className="px-4 py-2 rounded-md bg-indigo-600 text-white hover:bg-indigo-700">Go to Complete Profile</button>
        </div>
      </div>
    )
  }

  if (precheck && precheck.profileKnown && !precheck.eligible) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="bg-white shadow">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Exam Registration</h1>
              <p className="text-sm text-gray-600">Eligibility check failed</p>
            </div>
            <button
              onClick={() => navigate('/student')}
              className="px-3 py-1.5 text-sm rounded-md border border-gray-300 text-gray-700 bg-white hover:bg-gray-50"
            >
              Back to Dashboard
            </button>
          </div>
        </header>
        <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="rounded-md bg-red-50 border border-red-300 px-4 py-3 text-sm text-red-800" role="alert">
            <p className="font-semibold mb-1">You are not eligible for this exam.</p>
            {precheck.reasons?.map((r, idx) => (
              <p key={idx}>{r}</p>
            ))}
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Exam Registration</h1>
            <p className="text-sm text-gray-600">Multi-step application form</p>
          </div>
          <button
            onClick={() => navigate('/student')}
            className="px-3 py-1.5 text-sm rounded-md border border-gray-300 text-gray-700 bg-white hover:bg-gray-50"
          >
            Back to Dashboard
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="mb-6">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-medium text-gray-700">
              Step {currentStep} of {steps.length}: {steps[currentStep - 1]}
            </span>
            <span className="text-xs text-gray-500">{Math.round(progress)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2.5">
            <div
              className="bg-indigo-600 h-2.5 rounded-full transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-3 flex justify-between text-xs text-gray-500">
            {steps.map((label, idx) => (
              <div key={label} className="flex-1 text-center">
                <div
                  className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold ${
                    idx + 1 <= currentStep ? 'bg-indigo-600 text-white' : 'bg-gray-200 text-gray-600'
                  }`}
                >
                  {idx + 1}
                </div>
                <div className="mt-1 hidden sm:block">{label}</div>
              </div>
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-md bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-700">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 rounded-md bg-green-50 border border-green-200 px-4 py-2 text-sm text-green-700">
            {success}
          </div>
        )}

        <div className="bg-white shadow rounded-lg p-6 mb-4">{renderStep()}</div>

        <div className="flex justify-between">
          <button
            type="button"
            disabled={currentStep === 1 || saving}
            onClick={() => setCurrentStep(s => Math.max(1, s - 1))}
            className={`px-4 py-2 rounded-md border text-sm ${
              currentStep === 1 || saving
                ? 'border-gray-200 text-gray-400 cursor-not-allowed'
                : 'border-gray-300 text-gray-700 bg-white hover:bg-gray-50'
            }`}
          >
            Previous
          </button>

          {currentStep < 3 && (
            <button
              type="button"
              disabled={saving || (currentStep === 1 && !isVerified)}
              onClick={
                currentStep === 1
                  ? handleStep1Next
                  : handleStep2Next
              }
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save & Continue'}
            </button>
          )}
        </div>
      </main>
    </div>
  )
}

export default ExamRegistrationWizard

