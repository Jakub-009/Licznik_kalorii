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
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Widżety Kalorio: ten sam wzór co na ekranie Dziś (ui/ring.js) – pierścień kalorii (limonka), w środku woda
 * z nieruchomą falą i ilością. 4×2: pierścień, liczba kcal, okrągłe przyciski. 2×2: pierścień, pod nim liczba kcal.
 *
 * Pierścień i teksty są rysowane jako obrazy (czcionka Google Sans jak w aplikacji), każdy dwa razy: jasny trafia do
 * kw_ring_day i kw_text_day (layout/), ciemny do kw_ring_night i kw_text_night (layout-night/, tworzony przy budowaniu
 * przez scripts/patch-android.mjs). Launcher sam wybiera układ według trybu telefonu, więc kolory zmieniają się bez odświeżania.
 *
 * Aplikacja po każdym zapisie przysyła gotowe teksty na dziś i kolejne dni (src/widget.js).
 */
final class KalorioWidgets {
    static final String ACTION_TICK = "pl.jakub009.kalorio.WIDGET_TICK";
    private static final String PREFS = "kalorio_widget";
    private static final String KEY = "snapshot";

    private static final int LIME = 0xFFC6EA4F;
    private static final int ORANGE = 0xFFF2994A;
    // Kolory: [jasny, ciemny] – jak w styles/tokens.css aplikacji.
    private static final int[] TRACK = {0xFFEDEDE8, 0xFF34342F};
    private static final int[] WATER_TRACK = {0xFFE1F1FB, 0xFF1D3442};
    private static final int[] WATER_BACK = {0xFFA4D8F5, 0xFF1C5273};
    private static final int[] WATER_FILL = {0xFF58B8EE, 0xFF1B74A9};
    private static final int[] INK = {0xFF141414, 0xFFF2F2EC};
    private static final int[] MUTED = {0xFF62625B, 0xFFA3A39A};
    private static final int[] WARN = {0xFFDD6A1F, 0xFFF2994A};

    private KalorioWidgets() {}

    /** Dzień do pokazania. */
    static final class Day {
        String big = "–";
        String unit = "Otwórz Kalorio";
        String waterNow = "–";
        String waterOf = "";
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
        Art art = new Art(context);
        if (large.length > 0) {
            Bitmap ringDay = art.ring(day, 162, 0);
            Bitmap ringNight = art.ring(day, 162, 1);
            Bitmap textDay = art.textLarge(day, 0);
            Bitmap textNight = art.textLarge(day, 1);
            for (int id : large) {
                RemoteViews views = base(context, day, R.layout.kalorio_widget_large, ringDay, ringNight, textDay, textNight);
                views.setOnClickPendingIntent(R.id.kw_meal, open(context, "add"));
                views.setOnClickPendingIntent(R.id.kw_water, open(context, "water"));
                // Bardzo niski widżet (gęsta siatka ekranu): bez przycisków, dotknięcie i tak otwiera aplikację.
                // W pionie telefonu wysokość widżetu to OPTION_APPWIDGET_MAX_HEIGHT.
                int height = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
                views.setViewVisibility(R.id.kw_buttons, height > 0 && height < 170 ? View.GONE : View.VISIBLE);
                manager.updateAppWidget(id, views);
            }
        }
        if (small.length > 0) {
            Bitmap ringDay = art.ring(day, 130, 0);
            Bitmap ringNight = art.ring(day, 130, 1);
            Bitmap textDay = art.textSmall(day, 0);
            Bitmap textNight = art.textSmall(day, 1);
            for (int id : small) {
                manager.updateAppWidget(id, base(context, day, R.layout.kalorio_widget_small, ringDay, ringNight, textDay, textNight));
            }
        }
        scheduleTick(context);
    }

    private static RemoteViews base(Context context, Day day, int layout, Bitmap ringDay, Bitmap ringNight, Bitmap textDay, Bitmap textNight) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        // Brakujący w danym układzie widok (…_night w jasnym, …_day w ciemnym) launcher pomija.
        views.setImageViewBitmap(R.id.kw_ring_day, ringDay);
        views.setImageViewBitmap(R.id.kw_ring_night, ringNight);
        views.setImageViewBitmap(R.id.kw_text_day, textDay);
        views.setImageViewBitmap(R.id.kw_text_night, textNight);
        views.setContentDescription(android.R.id.background, day.label);
        views.setOnClickPendingIntent(android.R.id.background, open(context, "today"));
        return views;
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
            day.big = chosen.optString("big", day.big).replace('\u202F', '\u00A0');
            day.unit = chosen.optString("unit", day.unit);
            // Dane z wersji 1.4–1.5 mają tylko całość („1,33 l z 3 l”) – do pierwszego otwarcia nowej aplikacji.
            String water = chosen.optString("water", "–");
            int split = water.indexOf(" z ");
            day.waterNow = chosen.optString("waterNow", split > 0 ? water.substring(0, split) : water).replace('\u202F', '\u00A0');
            day.waterOf = chosen.optString("waterOf", split > 0 ? water.substring(split + 1) : "").replace('\u202F', '\u00A0');
            day.label = chosen.optString("label", day.label);
            day.fraction = (float) chosen.optDouble("fraction", 0);
            day.waterFraction = (float) chosen.optDouble("waterFraction", 0);
            day.over = chosen.optBoolean("over", false);
        } catch (Exception ignored) {
            // uszkodzone dane – zostaje widok „Otwórz Kalorio”
        }
        return day;
    }

    // ───────────── rysowanie ─────────────

    /** Rysunki widżetu. Rozmiary w dp, jak w projekcie (podgląd w Skia). */
    static final class Art {
        private final Context context;
        private final float dp;
        private final int densityDpi;
        private final Typeface regular;
        private final Typeface medium;

        Art(Context context) {
            this.context = context;
            this.dp = context.getResources().getDisplayMetrics().density;
            this.densityDpi = context.getResources().getDisplayMetrics().densityDpi;
            this.regular = font(context, R.font.kw_sans_regular, Typeface.NORMAL);
            this.medium = font(context, R.font.kw_sans_medium, Typeface.BOLD);
        }

        private static Typeface font(Context context, int id, int fallbackStyle) {
            try {
                return context.getResources().getFont(id);
            } catch (Exception e) {
                return Typeface.create(Typeface.SANS_SERIF, fallbackStyle);
            }
        }

        private Bitmap bitmap(float widthDp, float heightDp) {
            Bitmap bitmap = Bitmap.createBitmap(Math.round(widthDp * dp), Math.round(heightDp * dp), Bitmap.Config.ARGB_8888);
            bitmap.setDensity(densityDpi);
            return bitmap;
        }

        /** Pierścień kalorii z wodą w środku. Proporcje jak w ui/ring.js (184: pierścień 17, promień 79, kula 62). */
        Bitmap ring(Day day, float sizeDp, int theme) {
            Bitmap bitmap = bitmap(sizeDp, sizeDp);
            Canvas canvas = new Canvas(bitmap);
            canvas.scale(dp, dp);
            float unit = sizeDp / 176f; // jak w aplikacji, ale bez marginesu wokół pierścienia
            float c = sizeDp / 2;
            float width = 17 * unit;
            float radius = c - width / 2;
            arc(canvas, c, radius, width, day.over ? 1f : day.fraction, day.over ? ORANGE : LIME, TRACK[theme]);
            icon(canvas, R.drawable.kw_ring_flame, c, c - radius, width * 0.78f);
            globe(canvas, c, 62 * unit, day.waterFraction, theme);
            boolean two = !day.waterOf.isEmpty();
            Paint now = text(medium, 25 * unit, INK[theme], day.waterNow, 104 * unit);
            now.setTextAlign(Paint.Align.CENTER);
            canvas.drawText(day.waterNow, c, c + (two ? 2 : 8) * unit, now);
            if (two) {
                Paint of = text(regular, 15 * unit, INK[theme], day.waterOf, 90 * unit);
                of.setTextAlign(Paint.Align.CENTER);
                canvas.drawText(day.waterOf, c, c + 20 * unit, of);
            }
            return bitmap;
        }

        private static void globe(Canvas canvas, float c, float r, float fraction, int theme) {
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(WATER_TRACK[theme]);
            canvas.drawCircle(c, c, r, paint);
            float f = clamp(fraction);
            if (f <= 0f) return;
            paint.setColor(WATER_BACK[theme]);
            canvas.drawPath(wave(c, r, Math.min(1f, f + 0.02f), 2.4f), paint);
            paint.setColor(WATER_FILL[theme]);
            canvas.drawPath(wave(c, r, f, 0f), paint);
        }

        /** Woda jako część koła (przecięcie ścieżek daje gładki brzeg, przycinanie płótna – poszarpany). */
        private static Path wave(float c, float r, float f, float phase) {
            float level = c + r - 2 * r * f;
            float height = 0.045f * r * Math.min(1f, Math.min(f * 12, (1 - f) * 12));
            Path water = new Path();
            water.moveTo(c - r - 1, c + r + 1);
            for (int i = 0; i <= 24; i++) {
                float x = c - r - 1 + (2 * r + 2) * i / 24f;
                water.lineTo(x, level + height * (float) Math.sin(i / 24f * 7 + phase));
            }
            water.lineTo(c + r + 1, c + r + 1);
            water.close();
            Path circle = new Path();
            circle.addCircle(c, c, r, Path.Direction.CW);
            water.op(circle, Path.Op.INTERSECT);
            return water;
        }

        private static void arc(Canvas canvas, float c, float r, float width, float fraction, int color, int track) {
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(width);
            paint.setColor(track);
            RectF box = new RectF(c - r, c - r, c + r, c + r);
            canvas.drawOval(box, paint);
            paint.setColor(color);
            float f = clamp(fraction);
            if (f >= 1f) {
                canvas.drawOval(box, paint);
            } else {
                // Zaokrąglony koniec: przy zerze zostaje kolorowa kropka pod ikoną.
                paint.setStrokeCap(Paint.Cap.ROUND);
                canvas.drawArc(box, -90f, Math.max(f * 360f, 0.01f), false, paint);
            }
        }

        private void icon(Canvas canvas, int drawable, float cx, float cy, float size) {
            Drawable icon = context.getDrawable(drawable);
            if (icon == null) return;
            // Granice w pikselach: płótno jest przeskalowane o dp, więc rysujemy w układzie bez skali.
            canvas.save();
            canvas.scale(1f / dp, 1f / dp);
            int half = Math.round(size * dp / 2);
            int x = Math.round(cx * dp), y = Math.round(cy * dp);
            icon.setBounds(x - half, y - half, x + half, y + half);
            icon.draw(canvas);
            canvas.restore();
        }

        private Paint text(Typeface face, float sizeDp, int color, String value, float maxWidthDp) {
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
            paint.setTypeface(face);
            paint.setTextSize(sizeDp);
            paint.setColor(color);
            float width = paint.measureText(value);
            if (width > maxWidthDp) paint.setTextSize(sizeDp * maxWidthDp / width);
            return paint;
        }

        /** Kolumna 4×2 (150 × 74 dp): liczba i „kcal zostało”. Woda jest w pierścieniu. */
        Bitmap textLarge(Day day, int theme) {
            Bitmap bitmap = bitmap(150, 74);
            Canvas canvas = new Canvas(bitmap);
            canvas.scale(dp, dp);
            canvas.drawText(day.big, -2, 46, text(medium, 52, day.over ? WARN[theme] : INK[theme], day.big, 150));
            canvas.drawText(day.unit, 0, 69, text(regular, 15, MUTED[theme], day.unit, 150));
            return bitmap;
        }

        /** Pod pierścieniem 2×2 (120 × 42 dp): liczba i opis, wyśrodkowane. */
        Bitmap textSmall(Day day, int theme) {
            Bitmap bitmap = bitmap(120, 42);
            Canvas canvas = new Canvas(bitmap);
            canvas.scale(dp, dp);
            Paint big = text(medium, 28, day.over ? WARN[theme] : INK[theme], day.big, 116);
            big.setTextAlign(Paint.Align.CENTER);
            canvas.drawText(day.big, 60, 24, big);
            Paint unit = text(regular, 12, MUTED[theme], day.unit, 116);
            unit.setTextAlign(Paint.Align.CENTER);
            canvas.drawText(day.unit, 60, 39, unit);
            return bitmap;
        }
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
