import { BaseAnalytics } from "./BaseAnalytics";
import { HelperFunctions } from "../HelperFunctions";
import { Analytics, logEvent as FBLogEvent } from "firebase/analytics";
import { FirebaseSingleton } from "../FirebaseSingleton";
import { FirebaseFeatures } from "../Types/FirebaseFeatures";

/**
 * Starts Firebase and returns its analytics, for the config's `analytics` list (or
 * `ENGINE.addAnalytics`). This is what `autoInitFirebase: true` used to do.
 * @param _features The Firebase features to start: auth, analytics and functions unless
 * said otherwise
 */
export function firebaseAnalytics(
    _features: FirebaseFeatures[] = [
        FirebaseFeatures.Auth,
        FirebaseFeatures.Analytics,
        FirebaseFeatures.Functions,
    ],
): FirebaseAnalytics {
    FirebaseSingleton.initialize(_features);
    return new FirebaseAnalytics(FirebaseSingleton.getAnalytics());
}

export class FirebaseAnalytics extends BaseAnalytics {

    private _analyticsInstance: Analytics;

    constructor(_firebaseAnalytics: Analytics) {
        super();
        if (!_firebaseAnalytics)
            throw new Error("Firebase Analytics is required");
        this._analyticsInstance = _firebaseAnalytics;
    }

    public initialize(): void {}

    public logEvent(eventName: string, valueToSum?: number, parameters?: { [key: string]: string; }): void {
        if (!this._analyticsInstance) {
            HelperFunctions.waitForTruth(
                () => Boolean(this._analyticsInstance),
                500
            ).then(() => {
                FBLogEvent(this._analyticsInstance, eventName, {
                    value: valueToSum,
                    ...parameters
                });
            });
            return;
        }
        return FBLogEvent(this._analyticsInstance, eventName, {
            value: valueToSum,
            ...parameters
        });
    }
}
