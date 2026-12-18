package pl.jakub009.kalorio;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

/** Widżet 4×2: kalorie, woda, przyciski „Posiłek” i „Woda”. Odbiera też odświeżenie po północy. */
public class KalorioWidgetLarge extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        KalorioWidgets.refreshAll(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        KalorioWidgets.refreshAll(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (KalorioWidgets.ACTION_TICK.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            KalorioWidgets.refreshAll(context);
        }
    }

    @Override
    public void onDisabled(Context context) {
        KalorioWidgets.refreshAll(context);
    }
}
