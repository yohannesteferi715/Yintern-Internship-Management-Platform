import { useRef, useState, type FormEvent } from "react";
import { StatusBadge } from "../../../components/ui/StateDisplay";
import type { BulkStudentUploadResponse } from "../../../types/api";
import { enrollmentApi } from "../api/enrollmentApi";

interface BulkStudentUploadBoxProps {
  onUploaded: () => Promise<void>;
  onError: (message: string | null) => void;
}

function escapeCsvField(value: string): string {
  const safe = /^[=@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function BulkStudentUploadBox({ onUploaded, onError }: BulkStudentUploadBoxProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState(false);
  const [result, setResult] = useState<BulkStudentUploadResponse | null>(null);

  async function handleDownloadTemplate(format: "csv" | "xlsx") {
    onError(null);
    setDownloadingTpl(true);
    try {
      await enrollmentApi.downloadStudentBulkTemplate(format);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Failed to download template.");
    } finally {
      setDownloadingTpl(false);
    }
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFile) return;
    onError(null);
    setUploading(true);
    try {
      const response = await enrollmentApi.bulkUploadStudents(selectedFile);
      setResult(response);
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      if (response.created_count > 0) {
        await onUploaded();
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Failed to process uploaded spreadsheet.");
    } finally {
      setUploading(false);
    }
  }

  function handleDownloadActivationCodes() {
    if (!result || result.created.length === 0) return;
    const header = [
      "Row",
      "Student ID",
      "Full Name",
      "Email",
      "Department",
      "Batch",
      "Activation Code",
      "Expires At",
    ];
    const lines = [
      header.map(escapeCsvField).join(","),
      ...result.created.map((row) =>
        [
          String(row.row_number),
          row.student.student_code,
          row.student.full_name,
          row.student.email,
          row.student.department_name,
          row.student.batch,
          row.activation_code,
          row.expires_at,
        ]
          .map(escapeCsvField)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "student_activation_codes.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div
      className="portal-banner"
      style={{ marginTop: "1rem", background: "#f8fafc" }}
      aria-labelledby="bulk-students-heading"
    >
      <div
        className="form-row"
        style={{ justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}
      >
        <div>
          <strong id="bulk-students-heading" style={{ display: "block" }}>
            Bulk Student Upload (CSV / Excel)
          </strong>
          <span className="muted">
            Upload a CSV or Excel (.xlsx) roster with columns:{" "}
            <code>student_code</code>, <code>full_name</code>, <code>email</code>,{" "}
            <code>department</code>, <code>batch</code> (optional <code>phone</code>). Duplicate IDs,
            duplicate emails, and invalid departments are checked row by row.
          </span>
        </div>
        <div className="form-row" style={{ gap: "0.5rem" }}>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={downloadingTpl}
            onClick={() => void handleDownloadTemplate("csv")}
          >
            CSV Template
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={downloadingTpl}
            onClick={() => void handleDownloadTemplate("xlsx")}
          >
            Excel Template
          </button>
        </div>
      </div>

      <form className="form-row" style={{ marginTop: "0.5rem" }} onSubmit={handleUpload}>
        <div className="field">
          <label htmlFor="stu-bulk-file">Select Spreadsheet (.csv or .xlsx)</label>
          <input
            ref={fileInputRef}
            id="stu-bulk-file"
            type="file"
            accept=".csv,.xlsx"
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <button
          className="btn btn--primary"
          type="submit"
          disabled={!selectedFile || uploading}
        >
          {uploading ? "Uploading & Validating..." : "Upload & Enroll Students"}
        </button>
      </form>

      {result && (
        <div style={{ marginTop: "0.9rem", display: "grid", gap: "0.85rem" }}>
          <div
            className={`portal-banner ${
              result.failed_count === 0
                ? "portal-banner--success"
                : result.created_count > 0
                  ? "portal-banner--warning"
                  : ""
            }`}
          >
            <div
              className="form-row"
              style={{ justifyContent: "space-between", alignItems: "center" }}
            >
              <div>
                <strong>
                  Upload Summary: {result.created_count} enrolled, {result.failed_count} failed (out
                  of {result.total_rows} rows)
                </strong>
              </div>
              {result.created.length > 0 && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={handleDownloadActivationCodes}
                >
                  Download Activation Codes (CSV)
                </button>
              )}
            </div>
          </div>

          {result.created.length > 0 && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Student</th>
                    <th>Department &amp; Batch</th>
                    <th>Activation Code</th>
                  </tr>
                </thead>
                <tbody>
                  {result.created.map((item) => (
                    <tr key={item.student.id}>
                      <td>#{item.row_number}</td>
                      <td>
                        <strong>{item.student.full_name}</strong>
                        <div className="muted">
                          {item.student.student_code} · {item.student.email}
                        </div>
                      </td>
                      <td>
                        {item.student.department_name} · Batch {item.student.batch}
                      </td>
                      <td>
                        <code>{item.activation_code}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {result.errors.length > 0 && (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Student ID</th>
                    <th>Email</th>
                    <th>Field</th>
                    <th>Validation Error</th>
                  </tr>
                </thead>
                <tbody>
                  {result.errors.map((err, idx) => (
                    <tr key={`${err.row_number}-${idx}`}>
                      <td>#{err.row_number}</td>
                      <td>{err.student_code ?? "—"}</td>
                      <td>{err.email ?? "—"}</td>
                      <td>
                        <StatusBadge variant="error" label={err.field ?? "row"} />
                      </td>
                      <td>{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
