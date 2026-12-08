import { prisma } from "../lib/db";
import { normalizeCertificateSerial } from "../lib/attendance-validation";

async function main() {
  const name = process.env.DEVICE_NAME?.trim();
  const suppliedSerial = process.env.DEVICE_CERT_SERIAL;
  const certificateSerial = suppliedSerial
    ? normalizeCertificateSerial(suppliedSerial)
    : null;

  if (!name || !certificateSerial) {
    throw new Error(
      "Set DEVICE_NAME and DEVICE_CERT_SERIAL (the serial from openssl x509 -in device.crt -noout -serial).",
    );
  }

  const device = await prisma.device.upsert({
    where: { certificateSerial },
    create: { name, certificateSerial },
    update: { name, enabled: true },
  });
  console.log(`Registered device ${device.name} (id ${device.id}, serial ${device.certificateSerial}).`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
