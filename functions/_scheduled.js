/**
 * RoomRental - Hold Cleanup Scheduled Function
 * Runs every 5 minutes to clean up expired room holds
 * Triggered by Cloudflare Pages Cron Trigger
 *
 * Cron schedule is configured in Cloudflare Pages Dashboard > Functions > Cron Triggers
 * or via wrangler.toml in Workers (not needed for Pages - configure in Dashboard)
 */

import { json, createClient } from '../lib/supabase.js';

/**
 * Scheduled function to clean up expired holds
 * Triggered by Cloudflare Pages Cron Trigger (configured in Dashboard)
 * @param {Object} args - Scheduled handler arguments
 * @param {Object} args.env - Environment bindings
 * @param {Date} args.scheduledTime - When the cron was scheduled to run
 * @param {Object} args.cronTrigger - Cron trigger metadata
 */
export async function scheduled({ env, scheduledTime, cronTrigger }) {
    const supabase = createClient(env);
    const startTime = Date.now();

    try {
        // 1. Find expired holds
        const { data: expiredHolds, error: holdsError } = await supabase
            .from('room_holds')
            .select('id, tenant_id, room_type_id, check_in_date, check_out_date, num_rooms')
            .lte('hold_expires_at', new Date().toISOString());

        if (holdsError) throw holdsError;

        if (!expiredHolds || expiredHolds.length === 0) {
            return json({
                success: true,
                message: 'No expired holds to clean up',
                deleted: 0,
                cancelled_bookings: 0,
                duration_ms: Date.now() - startTime
            });
        }

        let deletedHolds = 0;
        let cancelledBookings = 0;

        // 2. Process each expired hold
        for (const hold of expiredHolds) {
            // Delete the expired hold
            const { error: deleteError } = await supabase
                .from('room_holds')
                .delete()
                .eq('id', hold.id);

            if (deleteError) {
                console.error(`Failed to delete hold ${hold.id}:`, deleteError);
                continue;
            }
            deletedHolds++;

            // Check for pending bookings that were using this hold
            // Auto-cancel bookings in 'hold' or 'pending' status that were using this hold
            const { data: pendingBookings } = await supabase
                .from('bookings')
                .select('id, tenant_id, booking_status')
                .eq('tenant_id', hold.tenant_id)
                .eq('room_type_id', hold.room_type_id)
                .eq('check_in_date', hold.check_in_date)
                .eq('check_out_date', hold.check_out_date)
                .in('booking_status', ['hold', 'pending'])
                .lte('created_at', hold.hold_expires_at); // Bookings created before hold expired

            if (pendingBookings && pendingBookings.length > 0) {
                for (const booking of pendingBookings) {
                    const { error: cancelError } = await supabase
                        .from('bookings')
                        .update({
                            booking_status: 'cancelled',
                            cancelled_at: new Date().toISOString(),
                            cancellation_reason: 'Hold expired without confirmation',
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', booking.id);

                    if (!cancelError) {
                        cancelledBookings++;
                    }
                }
            }
        }

        // 3. Also auto-cancel bookings in 'hold' or 'pending' status
        // that have no active hold and are past their expected confirmation window
        const { data: orphanBookings } = await supabase
            .from('bookings')
            .select('id, tenant_id')
            .in('booking_status', ['hold', 'pending'])
            .lt('updated_at', new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()); // 2 hours ago

        if (orphanBookings && orphanBookings.length > 0) {
            for (const booking of orphanBookings) {
                const { error: cancelError } = await supabase
                    .from('bookings')
                    .update({
                        booking_status: 'cancelled',
                        cancelled_at: new Date().toISOString(),
                        cancellation_reason: 'Auto-cancelled: no confirmation within timeout',
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', booking.id);

                if (!cancelError) {
                    cancelledBookings++;
                }
            }
        }

        const duration = Date.now() - startTime;

        return json({
            success: true,
            deleted_holds: deletedHolds,
            cancelled_bookings: cancelledBookings,
            duration_ms: duration
        });
    } catch (e) {
        console.error('Cleanup holds error:', e);
        return json({
            success: false,
            error: e.message,
            duration_ms: Date.now() - startTime
        }, 500);
    }
}