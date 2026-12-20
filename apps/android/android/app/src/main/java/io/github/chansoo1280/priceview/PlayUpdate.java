package io.github.chansoo1280.priceview;

import android.app.Activity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.*;
import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.*;

@CapacitorPlugin(name = "PlayUpdate")
public class PlayUpdate extends Plugin {
    private AppUpdateManager manager;
    private ActivityResultLauncher<IntentSenderRequest> launcher;
    private PluginCall pending;
    private final InstallStateUpdatedListener listener = state -> {
        int status = state.installStatus();
        if (status == InstallStatus.DOWNLOADED || status == InstallStatus.FAILED || status == InstallStatus.CANCELED) {
            notifyListeners("changed", new JSObject());
        }
    };

    @Override
    public void load() {
        manager = AppUpdateManagerFactory.create(getContext());
        manager.registerListener(listener);
        launcher = getBridge().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), result -> {
            PluginCall call = pending;
            pending = null;
            if (call == null) return;
            if (result.getResultCode() == Activity.RESULT_OK) call.resolve();
            else call.reject("Update canceled or failed");
        });
    }

    @Override
    protected void handleOnDestroy() {
        manager.unregisterListener(listener);
    }

    private boolean eligible(AppUpdateInfo info, int type, int target) {
        return info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
            && info.availableVersionCode() >= target && info.isUpdateTypeAllowed(type);
    }

    @PluginMethod
    public void check(PluginCall call) {
        manager.getAppUpdateInfo().addOnSuccessListener(info -> {
            JSObject state = new JSObject();
            int status = info.installStatus();
            state.put("ready", status == InstallStatus.DOWNLOADED);
            state.put("downloading", status == InstallStatus.DOWNLOADING || status == InstallStatus.PENDING
                || status == InstallStatus.INSTALLING);
            state.put("resume", info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS);
            state.put("code", info.availableVersionCode());
            state.put("flexible", eligible(info, AppUpdateType.FLEXIBLE, 1));
            state.put("immediate", eligible(info, AppUpdateType.IMMEDIATE, 1));
            call.resolve(state);
        }).addOnFailureListener(e -> call.reject("Play unavailable", e));
    }

    @PluginMethod
    public void start(PluginCall call) {
        int type = call.getBoolean("immediate", false) ? AppUpdateType.IMMEDIATE : AppUpdateType.FLEXIBLE;
        int target = call.getInt("target", Integer.MAX_VALUE);
        manager.getAppUpdateInfo().addOnSuccessListener(info -> {
            boolean resume = type == AppUpdateType.IMMEDIATE
                && info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
            if (pending != null || !(resume || eligible(info, type, target))) {
                call.reject("Update unavailable");
                return;
            }
            pending = call;
            try {
                if (manager.startUpdateFlowForResult(info, launcher, AppUpdateOptions.newBuilder(type).build())) return;
            } catch (RuntimeException ignored) {
                // The activity may have stopped between the query and launch.
            }
            pending = null;
            call.reject("Unable to launch Play");
        }).addOnFailureListener(e -> call.reject("Play unavailable", e));
    }

    @PluginMethod
    public void complete(PluginCall call) {
        manager.completeUpdate().addOnSuccessListener(v -> call.resolve())
            .addOnFailureListener(e -> call.reject("Installation failed", e));
    }
}
