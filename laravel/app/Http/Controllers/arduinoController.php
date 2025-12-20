<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Student;

class arduinoController extends Controller
{
    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'nullable|string|max:255',
            'card_id' => 'required|string',
            'student_id' => 'nullable|string|max:255',
            'present_status' => 'nullable|boolean'
        ]);

        $student = Student::where('card_id', $validated['card_id'])->first();

        if ($student) {
            if ($student->present_status == 0) {
                $student->present_status = 1;
                $student->save();

                return response()->json([
                    'success' => true,
                    'message' => 'Student status updated to Present',
                    'data' => $student
                ], 200);
            } else {
                return response()->json([
                    'success' => false,
                    'message' => 'Student already marked as Present',
                    'data' => $student
                ], 200);
            }
        } else {
            $entry = Student::create($validated);

            return response()->json([
                'success' => true,
                'message' => 'Student record created successfully',
                'data' => $entry
            ], 201);
        }
    }
}
