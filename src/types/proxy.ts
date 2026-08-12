export interface ProxyUser {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  cccdNumber: string;
  dateOfBirth: string;
  address: string;
  emailVerified: boolean;
  role: 'shareholder' | 'firm';
  createdAt: string;
}

export interface ProxyCompany {
  id: string;
  ticker: string;
  companyName: string;
  companyNameVn: string;
  exchange: 'HOSE' | 'HNX' | 'UPCOM' | 'SGX' | 'SET' | 'mai';
  sector: string;
}

export interface Resolution {
  id: string;
  number: string;
  title: string;
  description: string;
}

export interface ProxyProposal {
  id: string;
  companyId: string;
  company?: ProxyCompany;
  title: string;
  description: string;
  proposalType: 'AGM' | 'EGM';
  meetingDate: string;
  recordDate: string;
  submissionDeadline: string;
  documentUrl: string;
  resolutions: Resolution[];
  uploadedBy: string;
  uploadedByName: string;
  status: 'active' | 'closed';
  isPublished: boolean;
  acceptsWetInkScan: boolean;
  acceptsEsign: boolean;
  submissionAddress: string;
  createdAt: string;
}

export interface ExtractedVerificationData {
  accountHolderName?: string;
  cccdNumber?: string;
  securitiesAccount?: string;
  ticker?: string;
  sharesOwned?: number;
  statementDate?: string;
  brokerName?: string;
  confidence?: 'high' | 'medium' | 'low';
}

export interface ProxyVerification {
  id: string;
  userId: string;
  proposalId: string;
  documentUrl: string;
  documentType: string;
  ocrRawText: string;
  extractedData: ExtractedVerificationData;
  verificationStatus: 'pending' | 'verified' | 'rejected';
  sharesOwned: number;
  securitiesAccount: string;
  verifiedAt?: string;
  rejectionReason?: string;
  createdAt: string;
}

export interface VotingInstruction {
  resolutionId: string;
  vote: 'approve' | 'reject' | 'abstain';
}

export interface SignatureData {
  signatureId?: string;
  documentHash?: string;
  signedAt?: string;
  signerIp?: string;
  signerEmail?: string;
  otpReference?: string;
  signatureMethod?: string;
  legalBasis?: string;
}

export interface ProxyDelegation {
  id: string;
  userId: string;
  proposalId: string;
  proposal?: ProxyProposal;
  verificationId: string;
  delegateName: string;
  delegateCccd: string;
  delegateType: 'firm' | 'individual';
  votingInstructions: VotingInstruction[];
  proxyDocumentUrl: string;
  signatureType: 'otp' | 'digital_ca';
  signatureData: SignatureData;
  otpVerified: boolean;
  legalAccepted: boolean;
  status: 'draft' | 'signed' | 'submitted';
  createdAt: string;
  updatedAt: string;
}

export interface ProxyNotification {
  id: string;
  userId: string;
  proposalId: string;
  type: 'new_proposal' | 'deadline_reminder' | 'verification_result' | 'delegation_signed';
  title: string;
  message: string;
  readAt?: string;
  createdAt: string;
}
