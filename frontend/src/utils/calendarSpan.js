const dateOnly = value =>
    value ? String(value).slice(0, 10) : '';

const timeOnly = value =>
    value ? String(value).slice(0, 5) : '';

export function dateRangeLabel(data, formatter) {

    const start = dateOnly(data?.event_date);

    const end = dateOnly(
        data?.event_end_date || start
    );

    if (!start) return '-';

    if (start === end) {
        return formatter(start);
    }

    return `${formatter(start)} - ${formatter(end)}`;
}

export function validCalendarRange(form) {

    const start = dateOnly(form.event_date);

    const end = dateOnly(
        form.event_end_date || start
    );

    if (!start || !end || end < start) {
        return false;
    }

    const days = (
        Date.parse(`${end}T00:00:00Z`) -
        Date.parse(`${start}T00:00:00Z`)
    ) / 86400000;

    if (!Number.isFinite(days) || days > 365) {
        return false;
    }

    if (form.all_day || form.allDay) {
        return true;
    }

    if (!form.start_time || !form.end_time) {
        return false;
    }

    return end > start ||
        timeOnly(form.end_time) >
        timeOnly(form.start_time);
}

function bounds(data) {

    const start = dateOnly(data.event_date);

    const end = dateOnly(
        data.event_end_date || start
    );

    if (data.all_day || data.allDay) {

        return [
            Date.parse(`${start}T00:00:00Z`),
            Date.parse(`${end}T00:00:00Z`) + 86400000,
        ];
    }

    return [
        Date.parse(
            `${start}T${timeOnly(data.start_time)}:00Z`
        ),

        Date.parse(
            `${end}T${timeOnly(data.end_time)}:00Z`
        ),
    ];
}

export function calendarConflict(
    events,
    form,
    excluded = null
) {

    if (
        !form.directorate ||
        form.directorate === 'lainnya' ||
        !validCalendarRange(form)
    ) {
        return null;
    }

    const [start, end] = bounds(form);

    return events.find(item => {

        if (
            item.directorate === 'lainnya' ||
            (
                excluded !== null &&
                String(item.id) === String(excluded)
            )
        ) {
            return false;
        }

        const sameOwner =
            form.directorate === 'direktorat' ||
            item.directorate === 'direktorat' ||
            form.directorate === item.directorate;

        if (!sameOwner) {
            return false;
        }

        const [otherStart, otherEnd] = bounds(item);

        return start < otherEnd &&
            end > otherStart;

    }) || null;
}