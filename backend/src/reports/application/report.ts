export type ReportFormat = 'PDF' | 'XLSX';
export type ReportAnswer = {
  item_snapshot: { code: string; statement: string };
  value: string | null;
  /** Free-text observation; absent in snapshots stored before it was reported. */
  notes?: string | null;
  improvement_action: string | null;
  evidence: Array<{
    description?: string;
    external_url?: string;
    file_name?: string;
  }>;
};
export type ReportSnapshot = {
  generated_at?: string;
  generated_by?: string;
  assessment: {
    assessed_at?: Date | string;
    header_snapshot: Record<string, unknown>;
    compliance_percentage: string | null;
    implementation_status: string | null;
    evidence_complete: boolean;
  };
  answers: ReportAnswer[];
};
