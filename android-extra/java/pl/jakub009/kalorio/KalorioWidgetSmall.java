package pl.jakub009.kalorio;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** Widżet 2×2: pierścień kalorii. */
public class KalorioWidgetSmall extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        KalorioWidgets.refreshAll(context);
    }

    @Override
    public void onDisabled(Context context) {
        KalorioWidgets.refreshAll(context);
    }
}
