import { google, drive_v3 } from "googleapis";

// Root case files folder on EC shared Drive
const ROOT_FOLDER_ID = "1697I9Oz9Vdobv0GzVZ01HeI8r9fdhF5B";

// Country folder mapping (Google Drive folder IDs)
export const COUNTRY_FOLDERS: Record<string, string> = {
  VN: "1Qxv2DJsKm56u5g-QCjx6gyYJvcaTzEd_",
  ID: "1eQRYgt-1vl_0wfjU5kZDTcO-8Qxv5McF",
  MY: "1B9IgnDVER6uF7Yi-08iDtCAyNmDgI2Bf",
  PH: "1BtRvZYEK-pj2MIIp33SCX17qXpZosTtR",
  TH: "1tFrj2tdLyIB7au92TBsyEouuSos2jGXF",
  SG: "", // will be created on first use
  SEA: "16_--X_hdZuTDm87qse8N7JBSI_rxGBwE",
};

// Market name → country code
export const MARKET_TO_COUNTRY: Record<string, string> = {
  Vietnam: "VN",
  Indonesia: "ID",
  Malaysia: "MY",
  Philippines: "PH",
  Thailand: "TH",
  Singapore: "SG",
  "Overseas Listed": "SEA",
};

export function getDriveClient(accessToken: string): drive_v3.Drive {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });
  return google.drive({ version: "v3", auth });
}

/** Search for a case folder matching the ticker within a country folder */
export async function searchCaseFolder(
  drive: drive_v3.Drive,
  ticker: string,
  countryCode: string
): Promise<{ folderId: string; folderName: string } | null> {
  const countryFolderId = COUNTRY_FOLDERS[countryCode];
  if (!countryFolderId) return null;

  const tickerUpper = ticker.toUpperCase();
  const tickerLower = ticker.toLowerCase();

  // Search for folders matching the ticker name within the country folder
  const res = await drive.files.list({
    q: `'${countryFolderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: "files(id, name, modifiedTime)",
    pageSize: 200,
  });

  const folders = res.data.files || [];
  // Exact match first, then case-insensitive match
  const match =
    folders.find((f) => f.name === tickerUpper || f.name === ticker) ||
    folders.find((f) => f.name?.toUpperCase() === tickerUpper) ||
    folders.find((f) => f.name?.toLowerCase().includes(tickerLower));

  if (match) {
    return { folderId: match.id!, folderName: match.name! };
  }
  return null;
}

/** Search all country folders for the ticker */
export async function searchAllCountries(
  drive: drive_v3.Drive,
  ticker: string
): Promise<{ folderId: string; folderName: string; country: string } | null> {
  for (const [code, folderId] of Object.entries(COUNTRY_FOLDERS)) {
    if (!folderId) continue;
    const result = await searchCaseFolder(drive, ticker, code);
    if (result) return { ...result, country: code };
  }
  return null;
}

/** Find the most recent glance file within a case folder (searches subfolders too) */
export async function findGlanceFile(
  drive: drive_v3.Drive,
  caseFolderId: string
): Promise<{ fileId: string; fileName: string; mimeType: string; modifiedTime: string } | null> {
  // First, get all subfolders (especially WD)
  const subRes = await drive.files.list({
    q: `'${caseFolderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: "files(id, name)",
    pageSize: 50,
  });
  const subfolders = subRes.data.files || [];
  const folderIds = [caseFolderId, ...subfolders.map((f) => f.id!)];

  const glancePatterns = ["glance", "at a glance", "at the glance", "WD", "deck", "deep dive"];
  const allCandidates: drive_v3.Schema$File[] = [];

  for (const fid of folderIds) {
    const res = await drive.files.list({
      q: `'${fid}' in parents and trashed = false and (mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' or mimeType = 'application/vnd.ms-excel')`,
      fields: "files(id, name, mimeType, modifiedTime)",
      pageSize: 50,
      orderBy: "modifiedTime desc",
    });
    if (res.data.files) allCandidates.push(...res.data.files);
  }

  if (allCandidates.length === 0) return null;

  // Score files by how well they match glance patterns
  const scored = allCandidates.map((f) => {
    const name = (f.name || "").toLowerCase();
    let score = 0;
    if (name.includes("glance")) score += 10;
    if (name.includes("at a glance") || name.includes("at the glance")) score += 15;
    if (name.includes("deck")) score += 5;
    if (name.includes("deep dive")) score += 3;
    // Prefer more recent files
    const age = Date.now() - new Date(f.modifiedTime || 0).getTime();
    score -= age / (1000 * 60 * 60 * 24 * 365); // penalize by years old
    return { file: f, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0].file;

  return {
    fileId: best.id!,
    fileName: best.name!,
    mimeType: best.mimeType!,
    modifiedTime: best.modifiedTime!,
  };
}

/** Download an Excel file from Drive as a Buffer */
export async function readExcelFromDrive(
  drive: drive_v3.Drive,
  fileId: string,
  mimeType: string
): Promise<Buffer> {
  if (mimeType === "application/vnd.google-apps.spreadsheet") {
    // Google Sheets → export as xlsx
    const res = await drive.files.export(
      { fileId, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
      { responseType: "arraybuffer" }
    );
    return Buffer.from(res.data as ArrayBuffer);
  } else {
    // Native xlsx/xls → download directly
    const res = await drive.files.get(
      { fileId, alt: "media" },
      { responseType: "arraybuffer" }
    );
    return Buffer.from(res.data as ArrayBuffer);
  }
}

/** Upload an Excel buffer to Drive */
export async function writeExcelToDrive(
  drive: drive_v3.Drive,
  parentFolderId: string,
  fileName: string,
  buffer: Buffer
): Promise<string> {
  const res = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [parentFolderId],
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
    media: {
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      body: require("stream").Readable.from(buffer),
    },
    fields: "id",
  });
  return res.data.id!;
}

/** Update an existing Excel file on Drive */
export async function updateExcelOnDrive(
  drive: drive_v3.Drive,
  fileId: string,
  buffer: Buffer
): Promise<void> {
  await drive.files.update({
    fileId,
    media: {
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      body: require("stream").Readable.from(buffer),
    },
  });
}

/** Create the folder structure: ticker folder → WD + company material subfolders */
export async function createFolderStructure(
  drive: drive_v3.Drive,
  ticker: string,
  countryCode: string
): Promise<{ tickerFolderId: string; wdFolderId: string; materialsFolderId: string }> {
  const countryFolderId = COUNTRY_FOLDERS[countryCode];
  if (!countryFolderId) throw new Error(`No Drive folder configured for country: ${countryCode}`);

  // Create ticker folder
  const tickerFolder = await drive.files.create({
    requestBody: {
      name: ticker.toUpperCase(),
      mimeType: "application/vnd.google-apps.folder",
      parents: [countryFolderId],
    },
    fields: "id",
  });
  const tickerFolderId = tickerFolder.data.id!;

  // Create WD and company material subfolders in parallel
  const [wdFolder, materialsFolder] = await Promise.all([
    drive.files.create({
      requestBody: {
        name: "WD",
        mimeType: "application/vnd.google-apps.folder",
        parents: [tickerFolderId],
      },
      fields: "id",
    }),
    drive.files.create({
      requestBody: {
        name: "company material",
        mimeType: "application/vnd.google-apps.folder",
        parents: [tickerFolderId],
      },
      fields: "id",
    }),
  ]);

  return {
    tickerFolderId,
    wdFolderId: wdFolder.data.id!,
    materialsFolderId: materialsFolder.data.id!,
  };
}
