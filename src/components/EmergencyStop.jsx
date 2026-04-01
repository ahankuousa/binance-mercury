function EmergencyStop({ onClick }) {
  return (
    <button className="emergency-stop" onClick={onClick}>
      🔴 緊急停止
    </button>
  );
}

export default EmergencyStop;
