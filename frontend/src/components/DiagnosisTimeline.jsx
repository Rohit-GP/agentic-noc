import { Check } from "lucide-react";

export default function DiagnosisTimeline({ events }) {
  return (
    <div className="timeline">

      {events.map((event, index) => (

        <div
          className="timeline-item"
          key={event.title}
        >

          <div
            className={`timeline-marker ${
              event.completed ? "completed" : "current"
            }`}
          >
            {event.completed ? (
              <Check size={11} />
            ) : (
              ""
            )}
          </div>

          {index < events.length - 1 && (
            <div className="timeline-line" />
          )}

          <div className="timeline-content">

            <strong>
              {event.title}
            </strong>

            <span>
              {event.time}
            </span>

          </div>

        </div>

      ))}

    </div>
  );
}