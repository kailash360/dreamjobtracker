"use client";

import { useRef, useState } from "react";
import { formatDateTime12Hour } from "@/lib/date-time-format";

type ResumeUploaderProps = {
  initialResumeUrl?: string | null;
  initialLastUploadedAt?: string | null;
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

export function ResumeUploader({ initialResumeUrl = null, initialLastUploadedAt = null }: ResumeUploaderProps) {
  const [resumeUrl, setResumeUrl] = useState<string | null>(initialResumeUrl);
  const [lastUploadedAt, setLastUploadedAt] = useState<string | null>(initialLastUploadedAt);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    <div className="grid">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: "none" }}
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
        className={`card ${isDragging ? "dropzone-active" : "dropzone"}`}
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
        style={{ cursor: "pointer" }}
      >
        <h3 style={{ marginTop: 0 }}>Drag & drop your PDF resume</h3>
        <p className="muted">Upload starts automatically as soon as a PDF is dropped.</p>
      </div>

      {isUploading ? (
        <div className="card">
          <p className="muted" style={{ marginTop: 0 }}>Uploading...</p>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>{progress}%</p>
        </div>
      ) : null}

      {error ? <p className="badge badge-red">{error}</p> : null}
      {warning ? (
        <p className="badge badge-yellow">
          Upload completed, but we could not extract readable text from this PDF. Please upload a text-based or OCR PDF for accurate matching.
        </p>
      ) : null}

      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn btn-primary" type="button" onClick={openFileDialog}>
          {resumeUrl ? "Replace Resume" : "Upload Resume"}
        </button>
        {resumeUrl ? (
          <a className="btn btn-secondary" href={resumeUrl} target="_blank" rel="noreferrer">
            Open Resume
          </a>
        ) : null}
      </div>
      <p className="muted" style={{ margin: 0 }}>
        Last uploaded at: {formatUploadedAt(lastUploadedAt)}
      </p>
    </div>
  );
}
