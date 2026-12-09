package com.commithealth.mobile

import android.content.Intent
import android.health.connect.HealthConnectManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.commithealth.mobile.ui.Backdrop
import com.commithealth.mobile.ui.PrivacyScreen
import com.commithealth.mobile.ui.theme.CommitHealthTheme

/** Public system alias and in-app help share the same policy; no health reads here. */
class PermissionsRationaleActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            CommitHealthTheme {
                Backdrop {
                    Column(
                        Modifier
                            .fillMaxSize()
                            .verticalScroll(rememberScrollState())
                            .statusBarsPadding()
                            .navigationBarsPadding()
                            .padding(20.dp)
                    ) {
                        PrivacyScreen(onBack = ::finish, onManagePermissions = ::openHealthPermissions)
                    }
                }
            }
        }
    }

    private fun openHealthPermissions() {
        try {
            startActivity(
                Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS)
                    .putExtra(Intent.EXTRA_PACKAGE_NAME, packageName)
            )
        } catch (_: Exception) {
            // Opened from Health Connect itself, which already shows the permissions.
        }
    }
}
