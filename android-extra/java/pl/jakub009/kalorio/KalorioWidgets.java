package pl.jakub009.kalorio;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Widżety Kalorio: 4×2 (kalorie, woda, przyciski) i 2×2 (pierścień kalorii).
 * Aplikacja po każdym zapisie przysyła gotowe teksty na dziś i kolejne dni (src/widget.js),
 * widżet tylko wybiera dzisiejszy dzień i rysuje pierścień. Po północy odświeża się sam.
 */
final class KalorioWidgets {
    static final String ACTION_TICK = "pl.jakub009.kalorio.WIDGET_TICK";
    private static final String PREFS = "kalorio_widget";
    private static final String KEY = "snapshot";

    private KalorioWidgets() {}

    /** Dzień do pokazania. */
    static final class Day {
        String big = "–";
        String unit = "Otwórz Kalorio";
        String goal = "";
        String water = "–";
        String label = "Kalorio";
        float fraction = 0f;
        float waterFraction = 0f;
        boolean over = false;
    }

    static void save(Context context, String json) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply();
        refreshAll(context);
    }

    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] large = manager.getAppWidgetIds(new ComponentName(context, KalorioWidgetLarge.class));
        int[] small = manager.getAppWidgetIds(new ComponentName(context, KalorioWidgetSmall.class));
        if (large.length == 0 && small.length == 0) {
            cancelTick(context);
            return;
        }
        Day day = today(context);
        for (int id : large) {
            RemoteViews views = views(context, day, true);
            // Niski widżet (gęsta siatka ekranu): bez paska wody, żeby zmieściły się przyciski.
            // W pionie telefonu wysokość widżetu to OPTION_APPWIDGET_MAX_HEIGHT.
            int height = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            boolean compact = height > 0 && height < 176;
            views.setViewVisibility(R.id.kw_water_row, compact ? View.GONE : View.VISIBLE);
            views.setViewVisibility(R.id.kw_water_bar, compact ? View.GONE : View.VISIBLE);
            manager.updateAppWidget(id, views);
        }
        for (int id : small) manager.updateAppWidget(id, views(context, day, false));
        scheduleTick(context);
    }

    // ───────────── dane ─────────────

    static Day today(Context context) {
        Day day = new Day();
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String json = prefs.getString(KEY, null);
        if (json == null) return day;
        try {
            JSONArray days = new JSONObject(json).getJSONArray("days");
            String today = LocalDate.now().toString();
            JSONObject chosen = null;
            // Dzisiejszy dzień; gdy go nie ma – ostatni wcześniejszy (cel się nie zmienia, nic nie zjedzone).
            for (int i = 0; i < days.length(); i++) {
                JSONObject row = days.getJSONObject(i);
                String date = row.optString("date");
                if (date.compareTo(today) <= 0) chosen = row;
                if (date.equals(today)) break;
            }
            if (chosen == null && days.length() > 0) chosen = days.getJSONObject(0);
            if (chosen == null) return day;
            day.big = chosen.optString("big", day.big);
            day.unit = chosen.optString("unit", day.unit);
            day.goal = chosen.optString("goal", "");
            day.water = chosen.optString("water", day.water);
            day.label = chosen.optString("label", day.label);
            day.fraction = (float) chosen.optDouble("fraction", 0);
            day.waterFraction = (float) chosen.optDouble("waterFraction", 0);
            day.over = chosen.optBoolean("over", false);
        } catch (Exception ignored) {
            // uszkodzone dane – zostaje widok „Otwórz Kalorio”
        }
        return day;
    }

    // ───────────── wygląd ─────────────

    static RemoteViews views(Context context, Day day, boolean large) {
        RemoteViews views = new RemoteViews(context.getPackageName(),
            large ? R.layout.kalorio_widget_large : R.layout.kalorio_widget_small);
        views.setTextViewText(R.id.kw_big, day.big);
        views.setTextViewText(R.id.kw_unit, day.unit);
        if (day.over) {
            // Od Androida 12 kolor z zasobów – zmienia się razem z trybem ciemnym bez odświeżania widżetu.
            if (Build.VERSION.SDK_INT >= 31) views.setColor(R.id.kw_big, "setTextColor", R.color.kw_warn);
            else views.setTextColor(R.id.kw_big, context.getColor(R.color.kw_warn));
        }
        float dp = context.getResources().getDisplayMetrics().density;
        if (large) {
            views.setTextViewText(R.id.kw_goal, day.goal);
            views.setTextViewText(R.id.kw_water_text, day.water);
            views.setProgressBar(R.id.kw_water_bar, 1000, Math.round(clamp(day.waterFraction) * 1000), false);
            views.setImageViewBitmap(R.id.kw_ring, ring(context, day, Math.round(60 * dp), 7 * dp));
            views.setOnClickPendingIntent(R.id.kw_meal, open(context, "add"));
            views.setOnClickPendingIntent(R.id.kw_water, open(context, "water"));
        } else {
            views.setImageViewBitmap(R.id.kw_ring, ring(context, day, Math.round(128 * dp), 11 * dp));
        }
        views.setContentDescription(android.R.id.background, day.label);
        views.setOnClickPendingIntent(android.R.id.background, open(context, "today"));
        return views;
    }

    /** Pierścień jak pasek „zostało” w aplikacji: limonkowy łuk od góry, po przekroczeniu celu cały w kolorze ostrzeżenia. */
    static Bitmap ring(Context context, Day day, int size, float stroke) {
        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(stroke);
        paint.setStrokeCap(Paint.Cap.ROUND);
        RectF box = new RectF(stroke / 2, stroke / 2, size - stroke / 2, size - stroke / 2);
        // Tor półprzezroczysty – pasuje do jasnego i ciemnego tła widżetu.
        paint.setColor(0x47807F78);
        canvas.drawArc(box, 0, 360, false, paint);
        float sweep = clamp(day.fraction) * 360f;
        if (day.over) {
            paint.setColor(context.getColor(R.color.kw_warn));
            canvas.drawArc(box, 0, 360, false, paint);
        } else if (sweep > 0) {
            paint.setColor(context.getColor(R.color.kw_lime));
            canvas.drawArc(box, -90, Math.max(sweep, 2f), false, paint);
        }
        return bitmap;
    }

    private static float clamp(float value) {
        return Float.isNaN(value) ? 0f : Math.max(0f, Math.min(1f, value));
    }

    // ───────────── otwieranie aplikacji ─────────────

    private static PendingIntent open(Context context, String target) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("kalorio://" + target), context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, target.hashCode(), intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // ───────────── odświeżenie po północy ─────────────

    private static PendingIntent tick(Context context) {
        Intent intent = new Intent(context, KalorioWidgetLarge.class).setAction(ACTION_TICK);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void scheduleTick(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        long at = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() + 60_000L;
        // Bez budzenia telefonu: przy wygaszonym ekranie odświeży się, gdy ekran się włączy.
        alarms.set(AlarmManager.RTC, at, tick(context));
    }

    private static void cancelTick(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms != null) alarms.cancel(tick(context));
    }
}
