-- SOPs get their own QR labels, and a step can link to a video.
ALTER TYPE "QrType" ADD VALUE 'SOP';
ALTER TABLE "SopStep" ADD COLUMN "videoUrl" TEXT;
