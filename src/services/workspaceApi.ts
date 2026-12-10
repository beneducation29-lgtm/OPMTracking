export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SheetMetadata {
  spreadsheetId: string;
  title: string;
  sheets: string[];
  spreadsheetUrl?: string;
}

export interface GoogleCalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  start: string;
  end: string;
  startTimeLabel?: string;
  location?: string;
  htmlLink?: string;
}

export interface GoogleTaskListItem {
  id: string;
  title: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  due?: string;
  status: 'needsAction' | 'completed';
}

async function googleFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (res.status === 204) {
    return {} as T;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      throw new Error(
        'Phiên kết nối Google Workspace đã hết hạn (401). Vui lòng nhấn "Kết nối lại Google" để tiếp tục đồng bộ.'
      );
    }
    const errMsg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Google API error (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

// --- Google Drive ---
export async function listDriveSpreadsheets(
  accessToken: string,
  searchQuery = ''
): Promise<DriveFileItem[]> {
  const qParts = [
    'trashed = false',
    "mimeType = 'application/vnd.google-apps.spreadsheet'",
  ];
  if (searchQuery.trim()) {
    const escaped = searchQuery.trim().replace(/'/g, "\\'");
    qParts.push(`name contains '${escaped}'`);
  }
  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '20',
  });
  const data = await googleFetch<{ files?: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );
  return data.files ?? [];
}

export async function listDriveRecentFiles(accessToken: string): Promise<DriveFileItem[]> {
  const params = new URLSearchParams({
    q: 'trashed = false',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '12',
  });
  const data = await googleFetch<{ files?: DriveFileItem[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );
  return data.files ?? [];
}

// --- Google Sheets ---
export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SheetMetadata> {
  const data = await googleFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
    accessToken
  );
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    sheets: (data.sheets ?? []).map((s) => s.properties?.title || 'Sheet1'),
    spreadsheetUrl: data.spreadsheetUrl,
  };
}

export async function readSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTabName: string,
  range = 'A1:M150'
): Promise<string[][]> {
  const fullRange = `${sheetTabName}!${range}`;
  const data = await googleFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(fullRange)}`,
    accessToken
  );
  return data.values ?? [];
}

export async function writeSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTabName: string,
  rows: string[][]
): Promise<void> {
  const fullRange = `${sheetTabName}!A1`;
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(fullRange)}:clear`,
    accessToken,
    { method: 'POST', body: '{}' }
  );

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(fullRange)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: fullRange,
        majorDimension: 'ROWS',
        values: rows,
      }),
    }
  );
}

export async function ensureAndWriteSheetTab(
  accessToken: string,
  spreadsheetId: string,
  tabTitle: string,
  rows: string[][]
): Promise<void> {
  const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
  if (!meta.sheets.includes(tabTitle)) {
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [{ addSheet: { properties: { title: tabTitle } } }],
        }),
      }
    );
  }
  await writeSheetValues(accessToken, spreadsheetId, tabTitle, rows);
}

export async function createLinkedSpreadsheet(
  accessToken: string,
  title: string,
  tabs: { title: string; rows: string[][] }[]
): Promise<SheetMetadata> {
  const created = await googleFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: tabs.map((t) => ({ properties: { title: t.title } })),
    }),
  });

  for (const tab of tabs) {
    await writeSheetValues(accessToken, created.spreadsheetId, tab.title, tab.rows);
  }

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties?.title || title,
    sheets: tabs.map((t) => t.title),
    spreadsheetUrl: created.spreadsheetUrl,
  };
}

// --- Google Calendar ---
export async function listCalendarEvents(
  accessToken: string,
  timeMinIso: string,
  timeMaxIso: string,
  calendarId = 'primary'
): Promise<GoogleCalendarEventItem[]> {
  const minDate = new Date(`${timeMinIso}T00:00:00Z`);
  minDate.setUTCDate(minDate.getUTCDate() - 1);
  const maxDate = new Date(`${timeMaxIso}T23:59:59Z`);
  maxDate.setUTCDate(maxDate.getUTCDate() + 1);

  const params = new URLSearchParams({
    timeMin: minDate.toISOString(),
    timeMax: maxDate.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '100',
  });

  const data = await googleFetch<{
    items?: {
      id: string;
      summary?: string;
      description?: string;
      location?: string;
      htmlLink?: string;
      start?: { date?: string; dateTime?: string };
      end?: { date?: string; dateTime?: string };
    }[];
  }>(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId
    )}/events?${params.toString()}`,
    accessToken
  );

  return (data.items ?? [])
    .map((ev) => {
      const startDate = ev.start?.date || ev.start?.dateTime?.slice(0, 10) || '';
      const endDate = ev.end?.date || ev.end?.dateTime?.slice(0, 10) || startDate;
      const startTimeLabel = ev.start?.dateTime
        ? ev.start.dateTime.slice(11, 16)
        : 'Cả ngày';
      return {
        id: ev.id,
        summary: ev.summary || '(Không có tiêu đề)',
        description: ev.description,
        start: startDate,
        end: endDate,
        startTimeLabel,
        location: ev.location,
        htmlLink: ev.htmlLink,
      };
    })
    .filter((ev) => ev.start >= timeMinIso && ev.start <= timeMaxIso);
}

export async function createCheckpointCalendarEvent(
  accessToken: string,
  payload: {
    title: string;
    description: string;
    dateIso: string;
    reminderMinutes?: number;
  },
  calendarId = 'primary'
): Promise<GoogleCalendarEventItem> {
  const startDt = `${payload.dateIso}T09:00:00+07:00`;
  const endDt = `${payload.dateIso}T10:00:00+07:00`;
  const firstReminder = payload.reminderMinutes ?? 1440;
  const created = await googleFetch<{
    id: string;
    summary?: string;
    description?: string;
    htmlLink?: string;
  }>(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        summary: `[CP Check] ${payload.title}`,
        description: payload.description,
        start: { dateTime: startDt },
        end: { dateTime: endDt },
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'popup', minutes: firstReminder },
            { method: 'popup', minutes: 60 },
          ],
        },
      }),
    }
  );

  return {
    id: created.id,
    summary: created.summary || `[CP Check] ${payload.title}`,
    description: created.description,
    start: payload.dateIso,
    end: payload.dateIso,
    startTimeLabel: '09:00',
    htmlLink: created.htmlLink,
  };
}

export async function updateCheckpointCalendarEvent(
  accessToken: string,
  eventId: string,
  payload: {
    title: string;
    description: string;
    dateIso: string;
  },
  calendarId = 'primary'
): Promise<GoogleCalendarEventItem> {
  const startDt = `${payload.dateIso}T09:00:00+07:00`;
  const endDt = `${payload.dateIso}T10:00:00+07:00`;
  const updated = await googleFetch<{
    id: string;
    summary?: string;
    description?: string;
    htmlLink?: string;
  }>(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId
    )}/events/${encodeURIComponent(eventId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({
        summary: `[CP Check] ${payload.title}`,
        description: payload.description,
        start: { dateTime: startDt },
        end: { dateTime: endDt },
      }),
    }
  );

  return {
    id: updated.id,
    summary: updated.summary || `[CP Check] ${payload.title}`,
    description: updated.description,
    start: payload.dateIso,
    end: payload.dateIso,
    startTimeLabel: '09:00',
    htmlLink: updated.htmlLink,
  };
}

export async function deleteCheckpointCalendarEvent(
  accessToken: string,
  eventId: string,
  calendarId = 'primary'
): Promise<void> {
  await googleFetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId
    )}/events/${encodeURIComponent(eventId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}

// --- Google Tasks ---
export async function listGoogleTaskLists(accessToken: string): Promise<GoogleTaskListItem[]> {
  const data = await googleFetch<{ items?: { id: string; title: string }[] }>(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists',
    accessToken
  );
  return data.items ?? [];
}

export async function listGoogleTasks(
  accessToken: string,
  taskListId = '@default'
): Promise<GoogleTaskItem[]> {
  const data = await googleFetch<{ items?: GoogleTaskItem[] }>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      taskListId
    )}/tasks?showCompleted=true&maxResults=50`,
    accessToken
  );
  return data.items ?? [];
}

export async function createGoogleTask(
  accessToken: string,
  taskListId: string,
  payload: { title: string; notes: string; dueIso: string }
): Promise<GoogleTaskItem> {
  return googleFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        title: payload.title,
        notes: payload.notes,
        due: `${payload.dueIso}T00:00:00.000Z`,
      }),
    }
  );
}

export async function toggleGoogleTaskCompletion(
  accessToken: string,
  taskListId: string,
  taskId: string,
  completed: boolean
): Promise<GoogleTaskItem> {
  return googleFetch<GoogleTaskItem>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      taskListId
    )}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: completed ? 'completed' : 'needsAction',
      }),
    }
  );
}
