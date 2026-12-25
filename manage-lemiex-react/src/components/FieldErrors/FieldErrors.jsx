import { AlertTriangle } from 'lucide-react';
import './FieldErrors.css';

const FieldErrors = ({ errors }) => {
  if (!errors || errors.length === 0) return null;

  return (
    <div className="field-loi" role="alert">
      {errors.map((message, index) => (
        <div key={index} className="field-loi-dong">
          <AlertTriangle size={13} aria-hidden="true" />
          <span>{message}</span>
        </div>
      ))}
    </div>
  );
};

export default FieldErrors;
