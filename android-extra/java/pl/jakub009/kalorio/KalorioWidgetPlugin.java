package pl.jakub009.kalorio;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Most aplikacja → widżet: zapisuje dane dnia (src/widget.js) i odświeża widżety. */
@CapacitorPlugin(name = "KalorioWidget")
public class KalorioWidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        String snapshot = call.getString("snapshot");
        if (snapshot == null) {
            call.reject("Brak danych widżetu");
            return;
        }
        KalorioWidgets.save(getContext(), snapshot);
        call.resolve();
    }
}
