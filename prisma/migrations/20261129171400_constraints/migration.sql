CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Final database-level guarantee against double booking:
-- no two active appointments for the same barber may overlap in time.
ALTER TABLE "Appointment"
  ADD CONSTRAINT "appointment_no_overlap"
  EXCLUDE USING gist (
    "barberId" WITH =,
    tsrange("startAt", "endAt", '[)') WITH &&
  ) WHERE ("status" IN ('PENDING', 'CONFIRMED'));

ALTER TABLE "Appointment" ADD CONSTRAINT "appointment_time_order" CHECK ("endAt" > "startAt");
ALTER TABLE "Review" ADD CONSTRAINT "review_rating_range" CHECK ("rating" BETWEEN 1 AND 5);
ALTER TABLE "WorkingHours" ADD CONSTRAINT "wh_range" CHECK ("weekday" BETWEEN 0 AND 6 AND "startMin" >= 0 AND "endMin" <= 1440 AND "endMin" > "startMin");
ALTER TABLE "Break" ADD CONSTRAINT "break_range" CHECK ("weekday" BETWEEN 0 AND 6 AND "endMin" > "startMin");
ALTER TABLE "Service" ADD CONSTRAINT "service_positive" CHECK ("price" >= 0 AND "durationMin" > 0);
