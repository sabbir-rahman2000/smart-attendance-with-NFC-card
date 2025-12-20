<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Student;

class backendController extends Controller
{
    public function update(Request $request)
    {
        $request->validate([
            'id' => 'required|exists:students,id',
            'name' => 'required|string|max:255',
            'present_status' => 'required|in:0,1',
        ]);

        $student = Student::findOrFail($request->id);
        $student->name = $request->name;
        $student->present_status = $request->present_status;
        $student->save();

        return redirect()->back()->with('success', 'Student updated successfully!');
    }
}
