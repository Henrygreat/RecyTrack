import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
  renderToBuffer,
} from "@react-pdf/renderer";
import QRCode from "qrcode";
import crypto from "crypto";
import type { CertificateStatus, CertificateType } from "@prisma/client";

export interface CertificatePdfData {
  id: string;
  reference: string;
  certificateNumber: string;
  verificationToken: string;
  certificateType: CertificateType;
  status: CertificateStatus;
  issueDate: Date | null;
  issuedByName: string | null;
  approvedAt: Date | null;
  approvedByName: string | null;
  processingStartDate: Date | null;
  processingCompleteDate: Date | null;
  totalMediaCount: number;
  sanitisationSummary: string | null;
  revokedAt: Date | null;
  revocationReason: string | null;
  notes: string | null;
  organization: {
    name: string;
    tradingName: string | null;
    registrationNumber: string | null;
    vatNumber: string | null;
    registeredAddress: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
    website: string | null;
    primaryColor: string | null;
    documentHeader: string | null;
    documentFooter: string | null;
  };
  customer: {
    name: string;
    reference: string;
    address: string | null;
    postcode: string | null;
  };
  items: Array<{
    id: string;
    mediaReference: string;
    mediaType: string;
    serialNumber: string | null;
    assetTag: string;
    processingType: string;
    processingMethod: string;
    processingDate: Date;
    outcomeStatus: string;
    verifiedByName: string | null;
  }>;
}

const CERTIFICATE_TITLES: Record<CertificateType, string> = {
  DATA_ERASURE: "Certificate of Data Erasure",
  PHYSICAL_DESTRUCTION: "Certificate of Physical Data Destruction",
  BATCH: "Combined Data Sanitisation Certificate",
};

function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getSafeAccentColor(color: string | null | undefined): string {
  if (color && /^#[0-9a-fA-F]{6}$/.test(color)) {
    return color;
  }
  return "#007e00";
}

function createStyles(accent: string) {
  return StyleSheet.create({
    page: {
      paddingTop: 34,
      paddingBottom: 56,
      paddingHorizontal: 36,
      fontFamily: "Helvetica",
      fontSize: 9,
      color: "#0f172a",
      backgroundColor: "#ffffff",
    },
    accentBar: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: 6,
      backgroundColor: accent,
    },
    headerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      paddingBottom: 14,
      borderBottomWidth: 1,
      borderBottomColor: "#e2e8f0",
      marginBottom: 16,
    },
    orgName: {
      fontSize: 16,
      fontFamily: "Helvetica-Bold",
      color: accent,
    },
    orgMeta: {
      fontSize: 8,
      color: "#475569",
      marginTop: 2,
    },
    docTitleBlock: {
      alignItems: "flex-end",
      maxWidth: 260,
    },
    docTitle: {
      fontSize: 13,
      fontFamily: "Helvetica-Bold",
      color: "#0f172a",
      textAlign: "right",
    },
    certNumber: {
      fontSize: 10,
      fontFamily: "Courier-Bold",
      color: accent,
      marginTop: 3,
    },
    statusBadge: {
      marginTop: 5,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 4,
      fontSize: 8,
      fontFamily: "Helvetica-Bold",
    },
    revokedBanner: {
      backgroundColor: "#fef2f2",
      borderWidth: 1,
      borderColor: "#fecaca",
      borderRadius: 4,
      padding: 8,
      marginBottom: 12,
    },
    revokedTitle: {
      fontSize: 9,
      fontFamily: "Helvetica-Bold",
      color: "#b91c1c",
    },
    revokedText: {
      fontSize: 8,
      color: "#991b1b",
      marginTop: 2,
    },
    gridRow: {
      flexDirection: "row",
      gap: 12,
      marginBottom: 14,
    },
    infoBox: {
      flex: 1,
      backgroundColor: "#f8fafc",
      borderWidth: 1,
      borderColor: "#e2e8f0",
      borderRadius: 4,
      padding: 10,
    },
    sectionLabel: {
      fontSize: 7.5,
      fontFamily: "Helvetica-Bold",
      color: "#64748b",
      textTransform: "uppercase",
      letterSpacing: 0.6,
      marginBottom: 6,
    },
    fieldRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 3,
    },
    fieldKey: {
      fontSize: 8,
      color: "#64748b",
    },
    fieldValue: {
      fontSize: 8.5,
      fontFamily: "Helvetica-Bold",
      color: "#0f172a",
      textAlign: "right",
      maxWidth: 155,
    },
    summaryBox: {
      borderLeftWidth: 3,
      borderLeftColor: accent,
      backgroundColor: "#f8fafc",
      paddingVertical: 8,
      paddingHorizontal: 10,
      marginBottom: 14,
    },
    summaryText: {
      fontSize: 8.5,
      lineHeight: 1.45,
      color: "#334155",
    },
    tableHeader: {
      flexDirection: "row",
      backgroundColor: "#0f172a",
      color: "#ffffff",
      paddingVertical: 6,
      paddingHorizontal: 6,
      borderTopLeftRadius: 3,
      borderTopRightRadius: 3,
      fontSize: 7.5,
      fontFamily: "Helvetica-Bold",
    },
    tableRow: {
      flexDirection: "row",
      borderBottomWidth: 1,
      borderBottomColor: "#e2e8f0",
      paddingVertical: 5,
      paddingHorizontal: 6,
      fontSize: 8,
    },
    tableRowAlt: {
      backgroundColor: "#f8fafc",
    },
    colRef: { width: "16%", fontFamily: "Courier" },
    colAsset: { width: "14%", fontFamily: "Courier" },
    colType: { width: "12%" },
    colSerial: { width: "18%", fontFamily: "Courier" },
    colMethod: { width: "18%" },
    colDate: { width: "11%" },
    colOutcome: { width: "11%", fontFamily: "Helvetica-Bold" },
    verificationCard: {
      marginTop: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderWidth: 1,
      borderColor: "#cbd5e1",
      borderRadius: 4,
      padding: 10,
      backgroundColor: "#f8fafc",
    },
    verificationInfo: {
      flex: 1,
      paddingRight: 12,
    },
    verificationUrl: {
      fontSize: 7.5,
      fontFamily: "Courier",
      color: accent,
      marginTop: 3,
    },
    qrImage: {
      width: 68,
      height: 68,
    },
    signatureRow: {
      marginTop: 14,
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 16,
    },
    signatureBox: {
      flex: 1,
      borderTopWidth: 1,
      borderTopColor: "#cbd5e1",
      paddingTop: 5,
    },
    signatureLabel: {
      fontSize: 7.5,
      color: "#64748b",
    },
    signatureValue: {
      fontSize: 8.5,
      fontFamily: "Helvetica-Bold",
      color: "#0f172a",
      marginTop: 2,
    },
    footer: {
      position: "absolute",
      bottom: 18,
      left: 36,
      right: 36,
      borderTopWidth: 1,
      borderTopColor: "#e2e8f0",
      paddingTop: 6,
      flexDirection: "row",
      justifyContent: "space-between",
      fontSize: 7,
      color: "#64748b",
    },
  });
}

function getStatusColors(status: CertificateStatus): { bg: string; color: string } {
  switch (status) {
    case "ISSUED":
      return { bg: "#dcfce7", color: "#166534" };
    case "REVOKED":
      return { bg: "#fee2e2", color: "#991b1b" };
    case "PENDING_APPROVAL":
      return { bg: "#fef3c7", color: "#92400e" };
    case "SUPERSEDED":
      return { bg: "#f3e8ff", color: "#6b21a8" };
    default:
      return { bg: "#f1f5f9", color: "#334155" };
  }
}

interface CertificatePdfDocumentProps {
  certificate: CertificatePdfData;
  qrCodeDataUrl: string;
  verificationUrl: string;
}

function CertificatePdfDocument({
  certificate,
  qrCodeDataUrl,
  verificationUrl,
}: CertificatePdfDocumentProps) {
  const accent = getSafeAccentColor(certificate.organization.primaryColor);
  const styles = createStyles(accent);
  const statusPalette = getStatusColors(certificate.status);
  const orgDisplayName = certificate.organization.tradingName || certificate.organization.name;

  return (
    <Document
      title={`${certificate.certificateNumber} - ${CERTIFICATE_TITLES[certificate.certificateType]}`}
      author={orgDisplayName}
      subject={`Data sanitisation certificate for ${certificate.customer.name}`}
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.accentBar} fixed />

        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ maxWidth: 250 }}>
            <Text style={styles.orgName}>{orgDisplayName}</Text>
            {certificate.organization.documentHeader && (
              <Text style={styles.orgMeta}>{certificate.organization.documentHeader}</Text>
            )}
            {certificate.organization.registeredAddress && (
              <Text style={styles.orgMeta}>{certificate.organization.registeredAddress}</Text>
            )}
            <Text style={styles.orgMeta}>
              {[
                certificate.organization.registrationNumber
                  ? `Co. Reg: ${certificate.organization.registrationNumber}`
                  : null,
                certificate.organization.vatNumber
                  ? `VAT: ${certificate.organization.vatNumber}`
                  : null,
              ]
                .filter(Boolean)
                .join("  |  ")}
            </Text>
            <Text style={styles.orgMeta}>
              {[
                certificate.organization.contactEmail,
                certificate.organization.contactPhone,
                certificate.organization.website,
              ]
                .filter(Boolean)
                .join("  •  ")}
            </Text>
          </View>

          <View style={styles.docTitleBlock}>
            <Text style={styles.docTitle}>{CERTIFICATE_TITLES[certificate.certificateType]}</Text>
            <Text style={styles.certNumber}>{certificate.certificateNumber}</Text>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: statusPalette.bg },
              ]}
            >
              <Text style={{ color: statusPalette.color }}>
                {certificate.status.replace(/_/g, " ")}
              </Text>
            </View>
          </View>
        </View>

        {/* Revocation warning if applicable */}
        {certificate.status === "REVOKED" && (
          <View style={styles.revokedBanner}>
            <Text style={styles.revokedTitle}>NOTICE: THIS CERTIFICATE HAS BEEN REVOKED</Text>
            <Text style={styles.revokedText}>
              Revoked on {formatDate(certificate.revokedAt)}
              {certificate.revocationReason ? ` — Reason: ${certificate.revocationReason}` : ""}
            </Text>
          </View>
        )}

        {/* Customer & Certificate Metadata */}
        <View style={styles.gridRow}>
          <View style={styles.infoBox}>
            <Text style={styles.sectionLabel}>Client / Asset Owner</Text>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldKey}>Organisation</Text>
              <Text style={styles.fieldValue}>{certificate.customer.name}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldKey}>Account Ref</Text>
              <Text style={styles.fieldValue}>{certificate.customer.reference}</Text>
            </View>
            {certificate.customer.address && (
              <View style={styles.fieldRow}>
                <Text style={styles.fieldKey}>Address</Text>
                <Text style={styles.fieldValue}>{certificate.customer.address}</Text>
              </View>
            )}
            {certificate.customer.postcode && (
              <View style={styles.fieldRow}>
                <Text style={styles.fieldKey}>Postcode</Text>
                <Text style={styles.fieldValue}>{certificate.customer.postcode}</Text>
              </View>
            )}
          </View>

          <View style={styles.infoBox}>
            <Text style={styles.sectionLabel}>Certificate Summary</Text>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldKey}>Reference</Text>
              <Text style={styles.fieldValue}>{certificate.reference}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldKey}>Issue Date</Text>
              <Text style={styles.fieldValue}>{formatDate(certificate.issueDate)}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldKey}>Processing Period</Text>
              <Text style={styles.fieldValue}>
                {certificate.processingStartDate || certificate.processingCompleteDate
                  ? `${formatDate(certificate.processingStartDate)} – ${formatDate(
                      certificate.processingCompleteDate
                    )}`
                  : "—"}
              </Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldKey}>Total Media Items</Text>
              <Text style={styles.fieldValue}>{certificate.totalMediaCount}</Text>
            </View>
          </View>
        </View>

        {/* Compliance Declaration */}
        <View style={styles.summaryBox}>
          <Text style={styles.sectionLabel}>Compliance Declaration</Text>
          <Text style={styles.summaryText}>
            {certificate.sanitisationSummary ||
              `${orgDisplayName} hereby certifies that the data-bearing media listed below were processed in accordance with documented ITAD data sanitisation and chain-of-custody controls. All media outcomes have been independently verified prior to certificate issuance.`}
          </Text>
          {certificate.notes && (
            <Text style={[styles.summaryText, { marginTop: 4 }]}>
              Notes: {certificate.notes}
            </Text>
          )}
        </View>

        {/* Media Schedule Table */}
        <Text style={styles.sectionLabel}>
          Processed Media Schedule ({certificate.items.length}{" "}
          {certificate.items.length === 1 ? "item" : "items"})
        </Text>
        <View style={styles.tableHeader} fixed>
          <Text style={styles.colRef}>Media Ref</Text>
          <Text style={styles.colAsset}>Asset Tag</Text>
          <Text style={styles.colType}>Type</Text>
          <Text style={styles.colSerial}>Serial Number</Text>
          <Text style={styles.colMethod}>Method</Text>
          <Text style={styles.colDate}>Date</Text>
          <Text style={styles.colOutcome}>Outcome</Text>
        </View>

        {certificate.items.map((item, idx) => (
          <View
            key={item.id}
            style={[styles.tableRow, idx % 2 === 1 ? styles.tableRowAlt : {}]}
            wrap={false}
          >
            <Text style={styles.colRef}>{item.mediaReference}</Text>
            <Text style={styles.colAsset}>{item.assetTag}</Text>
            <Text style={styles.colType}>{item.mediaType.replace(/_/g, " ")}</Text>
            <Text style={styles.colSerial}>{item.serialNumber || "N/A"}</Text>
            <Text style={styles.colMethod}>{item.processingMethod.replace(/_/g, " ")}</Text>
            <Text style={styles.colDate}>{formatDate(item.processingDate)}</Text>
            <Text
              style={[
                styles.colOutcome,
                {
                  color:
                    item.outcomeStatus === "PASSED" ||
                    item.outcomeStatus === "VERIFIED" ||
                    item.outcomeStatus === "DESTROYED" ||
                    item.outcomeStatus === "SUCCESSFUL"
                      ? "#15803d"
                      : "#334155",
                },
              ]}
            >
              {item.outcomeStatus.replace(/_/g, " ")}
            </Text>
          </View>
        ))}

        {/* Authorisation & QR Verification */}
        <View style={styles.signatureRow} wrap={false}>
          <View style={styles.signatureBox}>
            <Text style={styles.signatureLabel}>Issued By</Text>
            <Text style={styles.signatureValue}>
              {certificate.issuedByName || orgDisplayName}
            </Text>
          </View>
          <View style={styles.signatureBox}>
            <Text style={styles.signatureLabel}>Approved By</Text>
            <Text style={styles.signatureValue}>
              {certificate.approvedByName || "Pending Approval"}
            </Text>
          </View>
          <View style={styles.signatureBox}>
            <Text style={styles.signatureLabel}>Approval Date</Text>
            <Text style={styles.signatureValue}>{formatDate(certificate.approvedAt)}</Text>
          </View>
        </View>

        <View style={styles.verificationCard} wrap={false}>
          <View style={styles.verificationInfo}>
            <Text style={styles.sectionLabel}>Online Authenticity Verification</Text>
            <Text style={{ fontSize: 8, color: "#334155", lineHeight: 1.4 }}>
              Scan the QR code or visit the verification link below to confirm this certificate&apos;s
              live status and processed media count directly with {orgDisplayName}.
            </Text>
            <Text style={styles.verificationUrl}>{verificationUrl}</Text>
          </View>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={qrCodeDataUrl} style={styles.qrImage} />
        </View>

        {/* Page Footer */}
        <View style={styles.footer} fixed>
          <Text>
            {certificate.organization.documentFooter ||
              `${orgDisplayName} • ${certificate.certificateNumber}`}
          </Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `Page ${pageNumber} of ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}

/**
 * Render a branded certificate PDF with embedded QR verification code.
 */
export async function renderCertificatePdfBuffer(
  certificate: CertificatePdfData,
  baseUrl: string
): Promise<{ buffer: Buffer; checksum: string; verificationUrl: string }> {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const verificationUrl = `${cleanBase}/verify/certificate/${certificate.verificationToken}`;

  const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, {
    width: 180,
    margin: 1,
    errorCorrectionLevel: "M",
  });

  const element = React.createElement(CertificatePdfDocument, {
    certificate,
    qrCodeDataUrl,
    verificationUrl,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = await renderToBuffer(element as any);
  const checksum = crypto.createHash("sha256").update(buffer).digest("hex");

  return { buffer, checksum, verificationUrl };
}
