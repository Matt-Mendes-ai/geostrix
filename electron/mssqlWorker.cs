// TASKS.csv #4318 — the SQL Server worker behind electron/mssqlClient.js. Windows PowerShell compiles it (Add-Type, C# 5) against the .NET
// Framework's own System.Data.SqlClient, which every Windows 10 / 11 has: Windows login (Integrated Security: the signed-in account, as acQuire
// uses), SQL login, named instances (server\instance) and LocalDB, with no native Node module to build for Electron or Linux.
// Protocol, one JSON object a line, UTF-8: the first line in is the connection; each later line is a request { id, op, sql?, n? } and gets one
// line back { id, ok, fields, rows (arrays), rowCount } or { id, ok: false, error, code }.
//   query  one statement, inside a transaction that is always rolled back (electron/dbGuard.js has already refused anything but SELECT / WITH)
//   open   the table import's reader (one scan, like the PostgreSQL cursor), in its own rolled-back transaction; fetch n reads the next n rows; close ends it
using System;
using System.Collections.Generic;
using System.Data;
using System.Data.SqlClient;
using System.Globalization;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

public static class GsSqlWorker
{
    static SqlConnection conn;
    static SqlTransaction cursorTxn;
    static SqlCommand cursorCmd;
    static SqlDataReader cursor;
    static int timeoutS = 120;
    static TextWriter outw;

    public static void Run(TextReader inr, TextWriter o)
    {
        outw = o;
        JavaScriptSerializer ser = new JavaScriptSerializer();
        ser.MaxJsonLength = int.MaxValue;
        string line = inr.ReadLine();
        try
        {
            Open(ser.Deserialize<Dictionary<string, object>>(line ?? "{}"));
            Reply("{\"ok\":true}");
        }
        catch (Exception e)
        {
            Reply(Failure(null, e));
            return;
        }
        while ((line = inr.ReadLine()) != null)
        {
            Dictionary<string, object> req;
            try { req = ser.Deserialize<Dictionary<string, object>>(line); }
            catch (Exception) { continue; }
            string id = Get(req, "id");
            string op = Get(req, "op");
            if (op == "end") break;
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"id\":");
            Str(sb, id);
            sb.Append(',');
            try
            {
                if (op == "query") Query(Get(req, "sql"), sb);
                else if (op == "open") { OpenCursor(Get(req, "sql")); Empty(sb); }
                else if (op == "fetch") Fetch(Convert.ToInt32(req["n"], CultureInfo.InvariantCulture), sb);
                else if (op == "close") { CloseCursor(); Empty(sb); }
                else throw new InvalidOperationException("Unknown request.");
                sb.Append('}');
                Reply(sb.ToString());
            }
            catch (Exception e)
            {
                Reply(Failure(id, e));
            }
        }
        CloseCursor();
        try { conn.Close(); } catch (Exception) { }
    }

    static void Open(Dictionary<string, object> c)
    {
        SqlConnectionStringBuilder b = new SqlConnectionStringBuilder();
        string host = Get(c, "host").Trim();
        string port = Get(c, "port").Trim();
        b.DataSource = port.Length > 0 ? host + "," + port : host;
        b.InitialCatalog = Get(c, "database").Trim();
        if (Get(c, "auth") == "sql")
        {
            b.IntegratedSecurity = false;
            b.UserID = Get(c, "user");
            b.Password = Get(c, "password");
        }
        else b.IntegratedSecurity = true;
        b.Encrypt = Flag(c, "ssl");
        b.TrustServerCertificate = Flag(c, "sslInsecure");
        b.ApplicationIntent = ApplicationIntent.ReadOnly;
        b.MultipleActiveResultSets = true; // the table list may be read while an import's reader is open
        int ct;
        b.ConnectTimeout = int.TryParse(Get(c, "connectTimeoutS"), out ct) && ct > 0 && ct <= 60 ? ct : 20; // a LocalDB instance starts on its first connection (seconds)
        b.ApplicationName = "GeoStrix";
        b.Pooling = false;
        int t;
        if (int.TryParse(Get(c, "timeoutS"), out t) && t > 0) timeoutS = t;
        conn = new SqlConnection(b.ConnectionString);
        conn.Open();
    }

    static void Query(string sql, StringBuilder sb)
    {
        SqlTransaction tx = conn.BeginTransaction();
        try
        {
            using (SqlCommand cmd = new SqlCommand(sql, conn, tx))
            {
                cmd.CommandTimeout = timeoutS;
                using (SqlDataReader r = cmd.ExecuteReader()) Write(r, int.MaxValue, sb);
            }
        }
        finally
        {
            try { tx.Rollback(); } catch (Exception) { }
        }
    }

    static void OpenCursor(string sql)
    {
        CloseCursor();
        cursorTxn = conn.BeginTransaction();
        cursorCmd = new SqlCommand(sql, conn, cursorTxn);
        cursorCmd.CommandTimeout = 0; // a big table is read for as long as it takes; Cancel in GeoStrix closes it
        cursor = cursorCmd.ExecuteReader();
    }

    static void Fetch(int n, StringBuilder sb)
    {
        if (cursor == null) throw new InvalidOperationException("The table import's reader is not open.");
        Write(cursor, Math.Max(0, n), sb);
    }

    static void CloseCursor()
    {
        if (cursor != null)
        {
            try { cursorCmd.Cancel(); } catch (Exception) { } // or Close() would read the rest of the table first
            try { cursor.Close(); } catch (Exception) { }
        }
        if (cursorTxn != null) { try { cursorTxn.Rollback(); } catch (Exception) { } }
        if (cursorCmd != null) { try { cursorCmd.Dispose(); } catch (Exception) { } }
        cursor = null; cursorCmd = null; cursorTxn = null;
    }

    static void Empty(StringBuilder sb) { sb.Append("\"ok\":true,\"fields\":[],\"rows\":[],\"rowCount\":0"); }

    static void Write(SqlDataReader r, int max, StringBuilder sb)
    {
        int nf = r.FieldCount;
        sb.Append("\"ok\":true,\"fields\":[");
        for (int i = 0; i < nf; i++)
        {
            if (i > 0) sb.Append(',');
            string nm = r.GetName(i);
            Str(sb, nm.Length > 0 ? nm : "column" + (i + 1).ToString(CultureInfo.InvariantCulture));
        }
        sb.Append("],\"rows\":[");
        int n = 0;
        while (n < max && nf > 0 && r.Read())
        {
            if (n > 0) sb.Append(',');
            sb.Append('[');
            for (int i = 0; i < nf; i++)
            {
                if (i > 0) sb.Append(',');
                Val(r, i, sb);
            }
            sb.Append(']');
            n++;
        }
        sb.Append("],\"rowCount\":").Append(n.ToString(CultureInfo.InvariantCulture));
    }

    static void Val(SqlDataReader r, int i, StringBuilder sb)
    {
        object v;
        try { v = r.GetValue(i); } catch (Exception) { sb.Append("null"); return; } // e.g. a CLR type this computer cannot load
        if (v == null || v is DBNull) { sb.Append("null"); return; }
        if (v is string) { Str(sb, (string)v); return; }
        if (v is bool) { sb.Append((bool)v ? "true" : "false"); return; }
        if (v is int || v is short || v is byte || v is long) { sb.Append(Convert.ToString(v, CultureInfo.InvariantCulture)); return; }
        if (v is decimal) { sb.Append(((decimal)v).ToString(CultureInfo.InvariantCulture)); return; }
        if (v is double || v is float)
        {
            double d = Convert.ToDouble(v, CultureInfo.InvariantCulture);
            if (double.IsNaN(d) || double.IsInfinity(d)) sb.Append("null");
            else sb.Append(d.ToString("R", CultureInfo.InvariantCulture));
            return;
        }
        if (v is DateTime) { Str(sb, ((DateTime)v).ToString("yyyy-MM-dd'T'HH:mm:ss.FFFFFFF", CultureInfo.InvariantCulture)); return; }
        if (v is DateTimeOffset) { Str(sb, ((DateTimeOffset)v).ToString("o", CultureInfo.InvariantCulture)); return; }
        if (v is byte[])
        {
            byte[] bytes = (byte[])v;
            if (bytes.Length > 1024) sb.Append("null");
            else Str(sb, "0x" + BitConverter.ToString(bytes).Replace("-", ""));
            return;
        }
        Str(sb, Convert.ToString(v, CultureInfo.InvariantCulture)); // Guid, TimeSpan, geometry / geography (as WKT), xml
    }

    static string Failure(string id, Exception e)
    {
        StringBuilder sb = new StringBuilder("{");
        if (id != null) { sb.Append("\"id\":"); Str(sb, id); sb.Append(','); }
        sb.Append("\"ok\":false,\"error\":");
        Str(sb, e.Message);
        SqlException se = e as SqlException;
        if (se != null) sb.Append(",\"code\":").Append(se.Number.ToString(CultureInfo.InvariantCulture));
        sb.Append('}');
        return sb.ToString();
    }

    static void Reply(string s)
    {
        outw.Write(s);
        outw.Write('\n');
        outw.Flush();
    }

    static string Get(Dictionary<string, object> d, string k)
    {
        object v;
        if (d == null || !d.TryGetValue(k, out v) || v == null) return "";
        return Convert.ToString(v, CultureInfo.InvariantCulture);
    }

    static bool Flag(Dictionary<string, object> d, string k)
    {
        object v;
        return d != null && d.TryGetValue(k, out v) && v is bool && (bool)v;
    }

    static void Str(StringBuilder sb, string s)
    {
        sb.Append('"');
        foreach (char ch in s)
        {
            switch (ch)
            {
                case '"': sb.Append("\\\""); break;
                case '\\': sb.Append("\\\\"); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (ch < ' ' || ch == (char)0x2028 || ch == (char)0x2029) sb.Append("\\u").Append(((int)ch).ToString("x4", CultureInfo.InvariantCulture));
                    else sb.Append(ch);
                    break;
            }
        }
        sb.Append('"');
    }
}
