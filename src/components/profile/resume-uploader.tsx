"use client";

import { useRef, useState } from "react";
import { formatDateTime12Hour } from "@/lib/date-time-format";

type ResumeUploaderProps = {
  initialResumeUrl?: string | null;
  initialLastUploadedAt?: string | null;
  showSteps?: boolean;
};

function formatUploadedAt(value: string | null) {
  if (!value) return "Not uploaded yet";
  return formatDateTime12Hour(value, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ResumeUploader({ initialResumeUrl = null, initialLastUploadedAt = null, showSteps = true }: ResumeUploaderProps) {
  const [resumeUrl, setResumeUrl] = useState<string | null>(initialResumeUrl);
  const [lastUploadedAt, setLastUploadedAt] = useState<string | null>(initialLastUploadedAt);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const step = isUploading ? 2 : resumeUrl ? 4 : 1;

  function openFileDialog() {
    fileInputRef.current?.click();
  }

  function uploadFile(file: File) {
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Only PDF files are supported.");
      return;
    }

    setError(null);
    setWarning(null);
    setIsUploading(true);
    setProgress(0);

    const formData = new FormData();
    formData.append("file", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/resume/upload");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      setIsUploading(false);
      let response: { success?: boolean; resumeUrl?: string | null; error?: string; warning?: string } = {};
      try {
        response = JSON.parse(xhr.responseText) as {
          success?: boolean;
          resumeUrl?: string | null;
          error?: string;
          warning?: string;
        };
      } catch {
        response = {};
      }

      if (xhr.status >= 200 && xhr.status < 300 && response.success) {
        setProgress(100);
        if (response.resumeUrl) {
          setResumeUrl(response.resumeUrl);
          setLastUploadedAt(new Date().toISOString());
        }
        if (response.warning) {
          setWarning(response.warning);
        }
        return;
      }
      setError(response.error ?? "Upload failed. Please try again.");
    };
    xhr.onerror = () => {
      setIsUploading(false);
      setError("Upload failed. Please try again.");
    };
    xhr.send(formData);
  }

  return (
    <div className="grid gap-2" style={{marginTop: 16}}>
      {showSteps ? (
        <div className="grid gap-2 md:grid-cols-4">
          {[
            { id: 1, label: "Upload" },
            { id: 2, label: "Parsing" },
            { id: 3, label: "Review" },
            { id: 4, label: "Save" },
          ].map((item) => (
            <div key={item.id} className={`rounded-xl border px-3 py-2 text-sm ${step >= item.id ? "border-blue-500 bg-blue-50 text-blue-700" : "border-border text-muted"}`}>
              {item.id}. {item.label}
            </div>
          ))}
        </div>
      ) : null}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            uploadFile(file);
          }
          event.currentTarget.value = "";
        }}
      />
      <div
        role="button"
        tabIndex={0}
        className={`card resume-dropzone ${isDragging ? "dropzone-active" : "dropzone"} cursor-pointer`}
        onClick={openFileDialog}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openFileDialog();
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          const file = event.dataTransfer.files?.[0];
          if (file) {
            uploadFile(file);
          }
        }}
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          border: "2px dashed #e0e0e0",
        }}
      >
        <h4 className="mt-0 muted">Drag & drop your PDF resume</h4>
        <p className="muted">Upload starts automatically as soon as a PDF is dropped.</p>
      </div>

      {isUploading ? (
        <div className="card">
          <p className="muted mt-0">Uploading and parsing resume...</p>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <p className="muted mb-0">{progress}%</p>
        </div>
      ) : null}

      {error ? <p className="badge badge-red">{error}</p> : null}
      {warning ? (
        <p className="badge badge-yellow">
          Upload completed, but we could not extract readable text from this PDF. Please upload a text-based or OCR PDF for accurate matching.
        </p>
      ) : null}
      <p className="muted m-0 resume-uploaded-at">
        Last uploaded at: {formatUploadedAt(lastUploadedAt)}
      </p>
    </div>
  );
}
