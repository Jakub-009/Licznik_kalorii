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
 * Widżety Kalorio (wariant A3): podwójny pierścień – zewnętrzny kalorie (limonka), wewnętrzny woda (niebieski),
 * z ikonami na początku pierścieni. 4×2: pierścień + liczba, woda, okrągłe przyciski. 2×2: pierścień z liczbą w środku.
 *
 * Pierścień i teksty są rysowane jako obrazy (czcionka Google Sans jak w aplikacji). Tekst jest rysowany dwa razy:
 * jasny trafia do kw_text_day (layout/), ciemny do kw_text_night (layout-night/, tworzony przy budowaniu przez
 * scripts/patch-android.mjs). Launcher sam wybiera układ według trybu telefonu, więc kolory zmieniają się bez odświeżania.
 *
 * Aplikacja po każdym zapisie przysyła gotowe teksty na dziś i kolejne dni (src/widget.js).
 * Podgląd projektu: ten sam rysunek w Skia, obrazki kw_preview_* w wyborze widżetów.
 */
final class KalorioWidgets {
    static final String ACTION_TICK = "pl.jakub009.kalorio.WIDGET_TICK";
    private static final String PREFS = "kalorio_widget";
    private static final String KEY = "snapshot";

    // Kolory stałe w obu trybach (pierścienie, przycisk wody).
    private static final int LIME = 0xFFC6EA4F;
    private static final int BLUE = 0xFF35A7E8;
    private static final int ORANGE = 0xFFF08A3C;
    private static final int TRACK = 0x33807F78;
    // Kolory tekstu: [jasny, ciemny] – jak w styles/tokens.css aplikacji.
    private static final int[] INK = {0xFF141414, 0xFFF2F2EC};
    private static final int[] MUTED = {0xFF62625B, 0xFFA3A39A};
    private static final int[] WARN = {0xFFDD6A1F, 0xFFF2994A};

    private KalorioWidgets() {}

    /** Dzień do pokazania. */
    static final class Day {
        String big = "–";
        String unit = "Otwórz Kalorio";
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
        Art art = new Art(context);
        if (large.length > 0) {
            Bitmap ring = art.ring(day, 162);
            Bitmap textDay = art.textLarge(day, 0);
            Bitmap textNight = art.textLarge(day, 1);
            for (int id : large) {
                RemoteViews views = base(context, day, R.layout.kalorio_widget_large, ring, textDay, textNight);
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
            Bitmap ring = art.ring(day, 147);
            Bitmap textDay = art.textSmall(day, 0);
            Bitmap textNight = art.textSmall(day, 1);
            for (int id : small) {
                manager.updateAppWidget(id, base(context, day, R.layout.kalorio_widget_small, ring, textDay, textNight));
            }
        }
        scheduleTick(context);
    }

    private static RemoteViews base(Context context, Day day, int layout, Bitmap ring, Bitmap textDay, Bitmap textNight) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        views.setImageViewBitmap(R.id.kw_ring, ring);
        // Brakujący w danym układzie widok (kw_text_night w jasnym, kw_text_day w ciemnym) launcher pomija.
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
            day.water = chosen.optString("water", day.water).replace('\u202F', '\u00A0');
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

        /** Podwójny pierścień, kolory niezależne od trybu (półprzezroczysty tor pasuje do obu teł). */
        Bitmap ring(Day day, float sizeDp) {
            Bitmap bitmap = bitmap(sizeDp, sizeDp);
            Canvas canvas = new Canvas(bitmap);
            canvas.scale(dp, dp);
            float size = sizeDp;
            float outerW = 0.105f * size, gap = 0.022f * size, innerW = 0.092f * size;
            float c = size / 2;
            float outerR = c - outerW / 2;
            float innerR = outerR - outerW / 2 - gap - innerW / 2;
            arc(canvas, c, outerR, outerW, day.over ? 1f : day.fraction, day.over ? ORANGE : LIME);
            arc(canvas, c, innerR, innerW, day.waterFraction, BLUE);
            icon(canvas, R.drawable.kw_ring_flame, c, c - outerR, outerW * 0.82f);
            icon(canvas, R.drawable.kw_ring_drop, c, c - innerR, innerW * 0.8f);
            return bitmap;
        }

        private static void arc(Canvas canvas, float c, float r, float width, float fraction, int color) {
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(width);
            paint.setColor(TRACK);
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

        /** Kolumna 4×2 (150 × 102 dp): liczba, „kcal zostało”, woda z kroplą. */
        Bitmap textLarge(Day day, int theme) {
            Bitmap bitmap = bitmap(150, 102);
            Canvas canvas = new Canvas(bitmap);
            canvas.scale(dp, dp);
            canvas.drawText(day.big, -2, 44, text(medium, 46, day.over ? WARN[theme] : INK[theme], day.big, 150));
            canvas.drawText(day.unit, 0, 68, text(regular, 15, MUTED[theme], day.unit, 150));
            icon(canvas, R.drawable.kw_text_drop, 8, 89, 16);
            canvas.drawText(day.water, 22, 94, text(regular, 15, INK[theme], day.water, 128));
            return bitmap;
        }

        /** Środek pierścienia 2×2 (80 × 52 dp): liczba i opis, wyśrodkowane. */
        Bitmap textSmall(Day day, int theme) {
            Bitmap bitmap = bitmap(80, 52);
            Canvas canvas = new Canvas(bitmap);
            canvas.scale(dp, dp);
            Paint big = text(medium, 30, day.over ? WARN[theme] : INK[theme], day.big, 76);
            big.setTextAlign(Paint.Align.CENTER);
            canvas.drawText(day.big, 40, 30, big);
            Paint unit = text(regular, 11.5f, MUTED[theme], day.unit, 70);
            unit.setTextAlign(Paint.Align.CENTER);
            canvas.drawText(day.unit, 40, 47, unit);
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
