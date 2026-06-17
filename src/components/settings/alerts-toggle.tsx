type AlertsToggleProps = {
  initialEnabled?: boolean;
};

export function AlertsToggle({ initialEnabled = true }: AlertsToggleProps) {
  return (
    <label className="alerts-toggle" aria-label="Enable or disable alerts">
      <span className="alerts-toggle-label">Email Alerts</span>
      <span className="alerts-toggle-control">
        <input
          className="alerts-toggle-input"
          type="checkbox"
          role="switch"
          defaultChecked={initialEnabled}
          aria-label="Alerts toggle"
        />
        <span className="alerts-toggle-track" aria-hidden="true">
          <span className="alerts-toggle-thumb" />
        </span>
      </span>
    </label>
  );
}
