export const formatHour = (hour) => `${String(hour).padStart(2, '0')}:00`;

/** One button per hour: free, selected, booked by someone, booked by me, or past. */
export default function SlotGrid({ rules, booked, date, now, selected, onSelect }) {
  const hours = Array.from(
    { length: rules.closingHour - rules.openingHour },
    (_, i) => rules.openingHour + i,
  );

  return (
    <div className="slots">
      {hours.map((hour) => {
        const taken = booked.find((slot) => slot.hour === hour);
        const past = date === now.date && hour <= now.hour;
        const isSelected = selected.includes(hour);
        const status = taken ? (taken.mine ? 'Yours' : 'Booked') : past ? 'Past' : isSelected ? 'Selected' : 'Free';

        return (
          <button
            key={hour}
            type="button"
            className={`slot ${status.toLowerCase()}`}
            disabled={Boolean(taken) || past}
            aria-pressed={isSelected}
            onClick={() => onSelect(hour)}
          >
            <strong>{formatHour(hour)}</strong>
            <span>{status}</span>
          </button>
        );
      })}
    </div>
  );
}
